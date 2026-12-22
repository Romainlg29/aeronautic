import type {
  Vector3Node,
  FloatNode,
  BooleanNode,
  Vector2Node,
} from "@aeronautic/core";
import {
  max,
  select,
  min,
  vec2,
  exp,
  mix,
  float,
  step,
  dot,
  vec3,
  If,
  Continue,
  bool,
  Loop,
  int,
  Break,
} from "three/tsl";
import type { AfterburnerHooks } from "../afterburnerHooks";
import { plumeField } from "../nodes/plume";
import { plumeBoundCoarse, plumeFrame, plumeBound } from "../nodes/plumeShape";
import type {
  PlumeFrame,
  PlumeContext,
  PlumeProfileNodes,
} from "../nodes/plumeTypes";
import { LUMINANCE } from "./luminance";
import type { planMarch } from "./march";
import type { PlumeRay } from "./ray";
import type { PlumeStage } from "./stages";

// Once every primary is down to this, nothing behind can show through
const OPAQUE_TRANSMITTANCE = 0.01;

type PlaceSampleInput = {
  origin: Vector3Node;
  direction: Vector3Node;
  travelled: FloatNode;
  hasFine: BooleanNode;
  fineStart: FloatNode;
  trainExit: FloatNode;
  fineStride: FloatNode;
  stride: FloatNode;
  axial: FloatNode;
};

/** Where the march stands, and how far this step goes. */
const placeSample = ({
  origin,
  direction,
  travelled,
  hasFine,
  fineStart,
  trainExit,
  fineStride,
  stride,
  axial,
}: PlaceSampleInput) => {
  const point = origin.add(direction.mul(travelled)).toVar();

  const beforeTrain = hasFine.and(travelled.lessThan(fineStart));

  const inTrain = hasFine
    .and(travelled.greaterThanEqual(fineStart))
    .and(travelled.lessThan(trainExit));

  // A coarse step never runs past the train's start, but stops on it
  const toTrain = max(fineStart.sub(travelled), 1e-4);

  const here = select(
    inTrain,
    fineStride,
    select(beforeTrain, min(stride, toTrain), stride),
  ).toVar();

  // Its own length for the eddies, and how much plume axis it crosses for
  // the cells, which only vary along it and are what aliases down the axis
  const footprint = vec2(here, here.mul(axial));

  return { point, here, beforeTrain, toTrain, footprint };
};

type AddSampleInput = {
  frame: PlumeFrame;
  footprint: Vector2Node;
  turbulent: BooleanNode;
  context: PlumeContext;
  octaves: number;
  hooks: AfterburnerHooks | undefined;
  here: FloatNode;
  fogAt: (distance: FloatNode) => FloatNode;
  travelled: FloatNode;
  light: Vector3Node;
  transmittance: Vector3Node;
  fogged: FloatNode;
  column: FloatNode;
  profileNodes: PlumeProfileNodes;
};

/** One step of the transfer equation, exact for a constant source over the step. */
const addSample = ({
  frame,
  footprint,
  turbulent,
  context,
  octaves,
  hooks,
  here,
  fogAt,
  travelled,
  light,
  transmittance,
  fogged,
  column,
  profileNodes,
}: AddSampleInput) => {
  const sample = plumeField(frame, { footprint, turbulent }, context, {
    octaves,
    hooks,
  });

  // One step of the transfer equation, exact for a constant source over the step:
  // a thick step saturates instead of overshooting
  const depth = sample.extinction.mul(here);
  const through = exp(depth.negate());

  // (1 - e^-τ) / τ, which loses every digit as τ goes to zero
  const share = mix(
    depth.mul(-0.5).add(1),
    float(1).sub(through).div(max(depth, 1e-3)),
    step(1e-3, depth),
  );

  // Fog between the camera and the sample takes its share of the light,
  // and puts its own colour in for the share of the backdrop it hides
  const fog = fogAt(travelled).toVar();

  light.addAssign(
    transmittance.mul(sample.emission).mul(share).mul(here).mul(fog.oneMinus()),
  );

  fogged.addAssign(
    dot(transmittance.mul(through.oneMinus()), vec3(...LUMINANCE)).mul(fog),
  );

  transmittance.mulAssign(through);

  column.addAssign(
    sample.mixture
      .mul(
        float(1).sub(
          profileNodes.air.temperatureKelvin.div(max(sample.temperature, 1)),
        ),
      )
      .mul(here),
  );
};

type SkipEmptySpaceInput = {
  outside: BooleanNode;
  farTier: BooleanNode;
  point: Vector3Node;
  context: PlumeContext;
  profileNodes: PlumeProfileNodes;
  here: FloatNode;
  travelled: FloatNode;
  beforeTrain: BooleanNode;
  toTrain: FloatNode;
};

/** Leaps over empty space, and gives the plume's frame at the point in the gas. */
const skipEmptySpace = ({
  outside,
  farTier,
  point,
  context,
  profileNodes,
  here,
  travelled,
  beforeTrain,
  toTrain,
}: SkipEmptySpaceInput) => {
  If(outside.and(farTier.not()), () => {
    const coarse = plumeBoundCoarse(point, context);

    If(coarse.greaterThan(0), () => {
      const leap = max(coarse.mul(profileNodes.stepSafety), here);

      travelled.addAssign(select(beforeTrain, min(leap, toTrain), leap));

      Continue();
    });
  });

  const frame = plumeFrame(point, context);

  const gap = plumeBound(frame, context);

  // In the gas, the coarse bound would not skip the next step either
  outside.assign(gap.greaterThan(0));

  // Empty space: skip at least a stride, so the loop never covers less
  // than an even march would, and spends almost nothing on the gap
  If(gap.greaterThan(0).and(farTier.not()), () => {
    const leap = max(gap.mul(profileNodes.stepSafety), here);

    travelled.addAssign(select(beforeTrain, min(leap, toTrain), leap));

    Continue();
  });

  return frame;
};

type MarchPlumeInput = PlumeStage & PlumeRay & ReturnType<typeof planMarch>;

/**
 * March the ray through the plume, solving the radiative transfer along it.
 * @internal
 */
export const marchPlume = (input: MarchPlumeInput) => {
  const { span, travelled } = input;

  // What reaches the camera from the plume, and what is left of the light
  // behind it, per primary
  const light = vec3(0).toVar();
  const transmittance = vec3(1).toVar();

  // How much hot gas the ray went through, for the haze
  const column = float(0).toVar();

  // How much of what the plume hides is fog in front of it, rather than
  // the scene behind: what each sample absorbs, times the fog at its depth
  const fogged = float(0).toVar();

  // Whether the last step was in empty space, where the coarse bound may skip
  const outside = bool(true).toVar();

  const gathered = { light, transmittance, column, fogged };

  Loop(
    { start: int(0), end: input.budgetSteps, type: "int", condition: "<" },
    () => {
      If(travelled.greaterThan(span.y), () => {
        Break();
      });

      const placed = placeSample(input);
      const frame = skipEmptySpace({ ...input, ...placed, outside });

      addSample({ ...input, ...placed, ...gathered, frame });

      // Opaque already, and nothing behind can show through
      If(
        max(max(transmittance.x, transmittance.y), transmittance.z).lessThan(
          OPAQUE_TRANSMITTANCE,
        ),
        () => {
          Break();
        },
      );

      travelled.addAssign(placed.here);
    },
  );

  return gathered;
};
