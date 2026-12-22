import type {
  FloatNode,
  SceneBackdrop,
  Vector3Node,
  Vector4Node,
} from "@aeronautic/core";
import {
  float,
  max,
  highpModelViewMatrix,
  vec4,
  length,
  varying,
  dot,
  vec3,
  If,
  Discard,
  Fn,
} from "three/tsl";
import { AFTERBURNER_ATTRIBUTES } from "../afterburnerAttributes";
import type { AfterburnerHooks } from "../afterburnerHooks";
import type { AfterburnerUniforms } from "../afterburnerUniforms";
import { plumeJet } from "../nodes/plumeJet";
import { type PlumeProfileNodes, PLUME_EPSILON } from "../nodes/plumeTypes";
import { addExitGlow } from "./exitGlow";
import { addHaze } from "./haze";
import {
  readInstance,
  readEngine,
  pickTier,
  placePlume,
  rotate,
} from "./instance";
import { LUMINANCE } from "./luminance";
import { planMarch } from "./march";
import { type PlumeRay, readRay } from "./ray";
import { marchPlume } from "./samples";
import { carryJet, readJet } from "./varyings";

/** @internal */
export type PlumeStage = {
  profileNodes: PlumeProfileNodes;
  time: FloatNode;
  uniforms: AfterburnerUniforms;
  hooks: AfterburnerHooks | undefined;
  backdrop: SceneBackdrop | undefined;
  octaves: number;
  haze: boolean;
};

/**
 * Everything worked out once per vertex: the jet, the hull and the varyings.
 * @internal
 */
export const buildVertexStage = ({
  profileNodes,
  uniforms,
  hooks,
}: Pick<PlumeStage, "profileNodes" | "uniforms" | "hooks">) => {
  const instance = readInstance(AFTERBURNER_ATTRIBUTES);
  const { outlineFit, place } = instance;

  // How far past a round plume the outline may reach. A custom one says
  const reach = hooks?.outline
    ? float(Math.max(hooks.outline.reach, 1))
    : max(outlineFit.y, 1);

  // The nozzle in view space through three's own high precision matrix, from
  // the camera being drawn with: no second copy of it to disagree with
  const exit = highpModelViewMatrix.mul(vec4(place.xyz, 1))
    .xyz as unknown as Vector3Node;

  const distanceMeters = length(exit);

  // The whole jet, once per vertex: it is constant along the plume
  const jet = plumeJet(readEngine(instance), profileNodes);
  const lod = pickTier(distanceMeters, uniforms);

  const placed = placePlume({
    ...instance,
    exit,
    jet,
    uniforms,
    reach,
    distanceMeters,
  });

  // The ray direction is the hull point minus the origin in the nozzle frame,
  // which is linear across a triangle and so interpolates exactly
  const varyings = carryJet({ ...instance, ...placed, lod, jet, reach });

  // Toward the sun, out of the world into the nozzle's frame. The mesh is
  // only ever translated, so its frame is the world's
  const sunWorld = profileNodes.sunDirection;

  const vSun = varying(
    rotate(placed.inverse, sunWorld.div(max(length(sunWorld), PLUME_EPSILON))),
    "vSun",
  ) as unknown as Vector3Node;

  return { ...varyings, vSun, vertex: placed.vertex };
};

type VertexStage = ReturnType<typeof buildVertexStage>;

type DevelopLightInput = PlumeStage &
  PlumeRay &
  ReturnType<typeof marchPlume> & { vExit: Vector4Node };

/** What the march gathered, as the camera shows it: exposed, and in the fog. */
const developLight = (input: DevelopLightInput) => {
  const { light, transmittance, column, fogged, hooks, uniforms } = input;

  // Opened up for a dim plume, as a camera metering it would be
  const exposed = light
    .mul(input.profileNodes.exposure)
    .mul(input.vExit.w)
    .toVar();

  const coverage = float(1).sub(dot(transmittance, vec3(...LUMINANCE)));

  If(
    coverage
      .lessThan(1e-4)
      .and(max(max(exposed.x, exposed.y), exposed.z).lessThan(1e-5))
      .and(column.lessThan(PLUME_EPSILON)),
    () => {
      Discard();
    },
  );

  const lit = hooks?.radiance
    ? hooks.radiance(exposed, {
        context: input.context,
        origin: input.origin,
        direction: input.direction,
        span: input.span,
        lod: input.tier,
        transmittance,
      })
    : exposed;

  // The fog the plume stands in front of, which the blend takes out of what
  // is behind: with the scene's own, it makes the fog the camera sees
  const out = vec3(lit)
    .add(vec3(uniforms.fog.color as unknown as Vector3Node).mul(fogged))
    .toVar();

  return { out, coverage };
};

/**
 * The fragment stage: the plume along this pixel's ray, premultiplied.
 * @internal
 */
export const createRadiance = (stage: PlumeStage, vertexStage: VertexStage) =>
  Fn(() => {
    const instance = readJet(vertexStage, stage.hooks);
    const ray = readRay({ ...stage, ...vertexStage, instance });

    If(ray.span.y.lessThanEqual(ray.span.x), () => {
      Discard();
    });

    const input = { ...stage, ...vertexStage, ...ray, instance };
    const plan = planMarch(input);
    const gathered = marchPlume({ ...input, ...plan });
    const { vGlow } = vertexStage;

    // A dry engine's gas is too cool to see: what glows is the hardware, only
    // up the nozzle from astern. Lit, the flame fills the pipe and hides it
    If(
      max(vGlow.x, vGlow.w)
        .greaterThan(0)
        .and(ray.direction.x.lessThan(-PLUME_EPSILON)),
      () => {
        addExitGlow({ ...input, ...gathered });
      },
    );

    const { out, coverage } = developLight({ ...input, ...gathered });

    if (stage.haze) {
      // The blend keeps (1 - coverage) of what is there. Adding what is behind
      // the plume, displaced, less that much of it straight, swaps the two
      If(ray.farTier.not(), () => {
        addHaze({
          ...input,
          ...gathered,
          closest: plan.closest,
          out,
          coverage,
        });
      });
    }

    return vec4(out, coverage);
  });
