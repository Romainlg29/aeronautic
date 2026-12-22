import {
  type FloatNode,
  type Vector4Node,
  type Vector3Node,
  type SceneBackdrop,
  sceneViewZ,
  sceneFogFactor,
} from "@aeronautic/core";
import { length, normalize, screenUV } from "three/tsl";
import type { AfterburnerUniforms } from "../afterburnerUniforms";
import { blackbody } from "../nodes/blackbody";
import { plumeSpan } from "../nodes/plumeShape";
import { plumeSunPhase } from "../nodes/plumeSun";
import type { PlumeProfileNodes, PlumeContext } from "../nodes/plumeTypes";
import type { readJet } from "./varyings";

type ReadRayInput = {
  instance: ReturnType<typeof readJet>;
  profileNodes: PlumeProfileNodes;
  time: FloatNode;
  vOrigin: Vector4Node;
  vDir: Vector4Node;
  vSun: Vector3Node;
  backdrop: SceneBackdrop | undefined;
  uniforms: AfterburnerUniforms;
};

/**
 * The ray through this pixel, what it crosses, and the light on it.
 * @internal
 */
export const readRay = ({
  instance,
  profileNodes,
  time,
  vOrigin,
  vDir,
  vSun,
  backdrop,
  uniforms,
}: ReadRayInput) => {
  const context: PlumeContext = {
    jet: instance,
    profile: profileNodes,
    time,
    blackbody: (temperatureKelvin) => blackbody(temperatureKelvin),
  };

  const origin = vOrigin.xyz;
  const tier = vOrigin.w;

  // Unit length, so t comes out in metres
  const alongRay = length(vDir.xyz);
  const direction = vDir.xyz.div(alongRay).toVar();

  // The sun, and how much of it the particles send down this ray: the
  // phase is the same for every sample of it
  const sun = normalize(vSun).toVar();

  context.sun = {
    direction: sun,
    phase: plumeSunPhase(direction, sun).toVar(),
  };

  // How far along this ray the opaque scene sits
  const sceneT = sceneViewZ(backdrop?.depth.sample(screenUV))
    .mul(alongRay)
    .div(vDir.w);

  // How deep in view space a point along the ray is, per metre of it: the
  // fog is three's, worked out from that depth as it is for a surface
  const depthPerMeter = vDir.w.negate().div(alongRay);

  const fogAt = (distance: FloatNode): FloatNode =>
    sceneFogFactor(uniforms.fog, distance.mul(depthPerMeter));

  const span = plumeSpan(
    { origin, direction },
    instance.outerRadius,
    instance.reach,
    sceneT,
  ).toVar();

  const nearTier = tier.lessThan(0.5);
  const farTier = tier.greaterThan(1.5);
  const crossed = span.y.sub(span.x);

  return {
    span,
    tier,
    origin,
    direction,
    context,
    fogAt,
    sceneT,
    nearTier,
    farTier,
    crossed,
  };
};

/** @internal */
export type PlumeRay = ReturnType<typeof readRay>;
