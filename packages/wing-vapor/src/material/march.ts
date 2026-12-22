import {
  sceneFogFactor,
  type FloatNode,
  type Vector3Node,
} from "@aeronautic/core";
import {
  Break,
  Continue,
  If,
  Loop,
  exp,
  float,
  int,
  max,
  min,
  select,
  vec3,
} from "three/tsl";
import type { Node, VarNode } from "three/webgpu";
import { vaporFieldParts, type VaporSample } from "../nodes/field";
import type { VaporMaterialOptions } from "../vaporMaterial";
import { readLight, scatteredLight, type VaporLight } from "./light";
import type { VaporMaterialNodes } from "./materialNodes";
import type { ViewRay } from "./viewRay";
import { extinctionAt, waterAt } from "./water";

/** Once every primary is down to this, nothing behind can show through */
const OPAQUE_TRANSMITTANCE = 0.01;

/**
 * Where the sunlight's path is looked up, metres towards the sun, and how
 * much of it that stands for. One look: two more, nearer and deeper, cost a
 * quarter of the frame to move the picture by a few levels.
 */
const SHADOW_AT_METERS = 1.5;
const SHADOW_PATH_METERS = 5;

/**
 * The least a sample may cover and still have its shade looked up: a hundred
 * such make less than one step of an 8 bit frame.
 */
const LEAST_SHADED = 3e-5;

/** The least step, in metres per metre of distance from the camera: a pixel */
const PIXEL_STEP = 0.0015;

/**
 * What the march reads.
 * @internal
 */
export type MarchStage = {
  options: Pick<VaporMaterialOptions, "table" | "shape" | "trails" | "effects">;
  nodes: VaporMaterialNodes;
  ray: ViewRay;
};

type FloatVariable = VarNode<"float", Node<"float">>;

/** What it adds up on the way. */
type MarchState = {
  light: VarNode<"vec3", Node<"vec3">>;
  transmittance: FloatVariable;

  /**
   * How much of what the vapour hides is fog in front of it, rather than the
   * scene behind: what each sample stops, times the fog at its depth
   */
  fogged: FloatVariable;
  travelled: FloatVariable;

  /**
   * Whether it is inside something that can fog. Coming in from clear air it
   * is offset by a share of its step, which turns bands into fine noise
   */
  inside: FloatVariable;
};

/** One sample inside the vapour */
type InsideSample = {
  point: Vector3Node;
  field: VaporSample;

  /** Its step */
  here: FloatNode;

  /**
   * How far the nearest part that can shade is, never more than the truth: a
   * shadow sample nearer than it is in clear air and adds nothing
   */
  untipped: FloatNode;
};

const sourcesOf = ({ nodes, options }: MarchStage) => ({
  field: nodes.field,
  shape: options.shape,
  trails: options.trails,
});

/**
 * The optical depth of cloud the sunlight crossed to reach a sample. A dry
 * patch, or what is behind a thick one, shows none of it.
 */
const shadeAt = (
  stage: MarchStage,
  light: VaporLight,
  sample: InsideSample,
  stopped: FloatNode,
): FloatNode => {
  const { nodes, options } = stage;
  const shade = float(0).toVar();

  if (!options.effects.selfShadow) return shade;

  const lookUp = () => {
    // Without the tips: a tube a metre across shades almost nothing, and its
    // trail is the dearest part to look up
    const toward = vaporFieldParts(
      sourcesOf(stage),
      sample.point.add(light.sunDirection.mul(SHADOW_AT_METERS)),
      { ...options.effects, tipVortices: false },
    );

    If(toward.outside.lessThanEqual(0), () => {
      shade.assign(
        waterAt(options.table, toward.deficit)
          .y.mul(nodes.extinction)
          .mul(SHADOW_PATH_METERS),
      );
    });
  };

  If(
    nodes.detail.greaterThan(0.5).and(stopped.greaterThan(LEAST_SHADED)),
    () => {
      If(sample.untipped.lessThan(SHADOW_AT_METERS), lookUp);
    },
  );

  return shade;
};

/**
 * Add what one sample scatters. Every droplet scatters what it stops; fog in
 * front takes its share, and puts its own colour in for what it hides.
 */
const addSample = (
  stage: MarchStage,
  light: VaporLight,
  state: MarchState,
  sample: InsideSample,
) => {
  const { nodes, options, ray } = stage;
  const deficit = sample.field.deficit.toVar();

  // Only past the dew point's deficit is there anything to look up
  If(deficit.greaterThan(nodes.field.saturationDeficit), () => {
    const extinction = extinctionAt(
      nodes,
      options.table,
      sample.point,
      deficit,
    );
    const through = exp(extinction.mul(sample.here).negate());
    const stopped = state.transmittance.mul(through.oneMinus()).toVar();
    const source = scatteredLight(
      light,
      shadeAt(stage, light, sample, stopped),
    );
    const fog = sceneFogFactor(
      nodes.fog,
      state.travelled.mul(ray.depthPerMeter),
    ).toVar();

    state.light.addAssign(source.mul(stopped).mul(fog.oneMinus()));
    state.fogged.addAssign(stopped.mul(fog));
    state.transmittance.mulAssign(through);
  });
};

/**
 * Skip clear air to the nearest part that could fog. The least skip is each
 * pixel's own, or neighbours would find thin fog or miss it in bands, and it
 * grows, so a ray that grazes a part does not run out of steps. The cone is
 * far thicker than a step: there neighbours march fastest in step.
 */
const skipClearAir = (
  { ray }: MarchStage,
  state: MarchState,
  field: VaporSample,
  at: { outside: FloatNode; footprint: FloatNode; index: Node<"int"> },
) => {
  If(at.outside.greaterThan(0), () => {
    const share = select(
      field.cone.greaterThan(at.outside),
      ray.jitter.mul(0.8).add(0.2).add(float(at.index).mul(0.02)),
      float(1),
    );

    state.travelled.addAssign(
      max(at.outside, max(at.footprint, 0.05).mul(share)),
    );
    state.inside.assign(0);
    Continue();
  });
};

const marchStep = (
  stage: MarchStage,
  light: VaporLight,
  state: MarchState,
  index: Node<"int">,
) => {
  const { nodes, options, ray } = stage;
  const { travelled, inside } = state;

  If(travelled.greaterThan(ray.last), () => {
    Break();
  });

  const point = nodes.camera.add(ray.direction.mul(travelled)).toVar();
  const field = vaporFieldParts(
    sourcesOf(stage),
    point,
    options.effects,
    ray.spans,
  );

  // In clear air the distance is all the march needs: the deficits are only
  // worked out past here
  const outside = field.outside.toVar();
  const untipped = field.untipped.toVar();
  const footprint = travelled.mul(PIXEL_STEP).toVar();

  skipClearAir(stage, state, field, { outside, footprint, index });

  // The part's own step, coarsened by what the view can spare, and never
  // finer than a pixel
  const here = min(
    max(field.step.mul(nodes.stepScale), footprint),
    ray.leave.sub(travelled).add(1e-3),
  ).toVar();

  If(inside.lessThan(0.5), () => {
    inside.assign(1);
    travelled.addAssign(ray.jitter.mul(here));
    Continue();
  });

  addSample(stage, light, state, { point, field, here, untipped });

  If(state.transmittance.lessThan(OPAQUE_TRANSMITTANCE), () => {
    Break();
  });

  travelled.addAssign(here);
};

/**
 * March the vapour along one ray.
 * @param stage What it reads
 * @returns The light it scatters, what it lets through and the fog before it
 * @internal
 */
export const marchVapor = (
  stage: MarchStage,
): Pick<MarchState, "light" | "transmittance" | "fogged"> => {
  const light = readLight(stage.nodes, stage.ray.direction);
  const state: MarchState = {
    light: vec3(0).toVar(),
    transmittance: float(1).toVar(),
    fogged: float(0).toVar(),
    travelled: stage.ray.first.toVar(),
    inside: float(0).toVar(),
  };

  Loop(
    { start: int(0), end: stage.nodes.maxSteps, type: "int", condition: "<" },
    ({ i }: { i: Node<"int"> }) => {
      marchStep(stage, light, state, i);
    },
  );

  return state;
};
