import type { FloatNode, Vector3Node, Vector4Node } from "@aeronautic/core";
import type { DataTexture } from "three";
import {
  If,
  clamp,
  dot,
  float,
  max,
  mix,
  select,
  texture,
  vec2,
  vec3,
} from "three/tsl";
import { CONDENSATION_MIN_RATIO, CONDENSATION_TEXELS } from "../condensation";
import { patchiness } from "../nodes/noise";
import type { VaporMaterialNodes } from "./materialNodes";

/**
 * The condensation table at one deficit.
 * @param table The table
 * @param deficit The deficit
 * @returns Grams per cubic metre, in the drier, the day's and the moister air
 * @internal
 */
export const waterAt = (
  table: DataTexture,
  deficit: FloatNode,
): Vector4Node => {
  const ratio = float(1).sub(clamp(deficit, 0, 1 - CONDENSATION_MIN_RATIO));
  const across = clamp(
    ratio.sub(CONDENSATION_MIN_RATIO).div(1 - CONDENSATION_MIN_RATIO),
    0,
    1,
  )
    .mul(CONDENSATION_TEXELS - 1)
    .add(0.5)
    .div(CONDENSATION_TEXELS);

  return texture(table, vec2(across, 0.5)).level(
    float(0),
  ) as unknown as Vector4Node;
};

/**
 * How moist the air is at one point, in its own frame. It moves aft past the
 * aircraft at the airspeed, the patches with it, and the shutter streaks them.
 */
const patchAt = (nodes: VaporMaterialNodes, point: Vector3Node): FloatNode => {
  const { field, eddyMeters } = nodes;
  const flow = vec3(field.cosAlpha, field.sinAlpha, field.flowZ);
  const drift = field.speedMetersPerSecond.mul(nodes.time);
  const streak = eddyMeters.add(
    field.speedMetersPerSecond.mul(nodes.shutterSeconds),
  );
  const air = point
    .sub(flow.mul(drift))
    .add(vec3(37.1, 11.3, 23.7).mul(nodes.seed));
  const downstream = dot(air, flow);
  const across = air.sub(flow.mul(downstream));

  return clamp(
    patchiness(vec3(downstream.div(streak), across.yz.div(eddyMeters))),
    -1,
    1,
  );
};

/**
 * How much a sample dims light, per metre.
 * @param nodes The material's uniforms
 * @param table The condensation table
 * @param point The sample
 * @param deficit The deficit there
 * @returns Extinction, per metre
 * @internal
 */
export const extinctionAt = (
  nodes: VaporMaterialNodes,
  table: DataTexture,
  point: Vector3Node,
  deficit: FloatNode,
): FloatNode => {
  const water = waterAt(table, deficit);

  // Far off, the patches are smaller than a pixel: the day's own humidity,
  // and none of the noise's hashes
  const patch = float(0).toVar();

  If(nodes.detail.greaterThan(0.5), () => {
    patch.assign(patchAt(nodes, point));
  });

  const grams = select(
    patch.lessThan(0),
    mix(water.y, water.x, patch.negate()),
    mix(water.y, water.z, patch),
  );

  return max(grams, 0).mul(nodes.extinction);
};
