import type { FloatNode, Vector3Node } from "@aeronautic/core";
import type { Texture } from "three";
import {
  max,
  min,
  clamp,
  vec2,
  smoothstep,
  exp,
  select,
  float,
  sqrt,
} from "three/tsl";
import {
  BURST_LENGTH,
  BURST_LOSS,
  BURST_SWELL,
  EDGE_MOST_DEFICIT,
  EDGE_SHARE,
} from "../vaporConstants";
import {
  type VaporFieldNodes,
  type Part,
  shapeRow,
  FAR,
  joined,
} from "./fieldShared";
import { BOUND_SAFETY } from "./spans";
import { sideLoading } from "./tipVortices";

/**
 * How far out the vortex fogs just here: thin at the apex and past the edge,
 * and the bound's own radius only where it is widest.
 */
const foggingRadius = (
  field: VaporFieldNodes,
  well: FloatNode,
  core: FloatNode,
): FloatNode => {
  const needed = max(field.saturationDeficit.mul(EDGE_SHARE), 1e-6);
  const reached = core.mul(sqrt(max(sqrt(well.div(needed)).sub(1), 0)));

  return min(reached.mul(1.05).add(0.1), field.edgeBoundMeters);
};

/**
 * A leading-edge vortex at one point.
 * @param field The field
 * @param shape The wing's tables
 * @param point The point, z folded
 * @param side Which wing, +1 or -1: the point is folded
 * @returns Its part of the field
 * @internal
 */
export const edgePart = (
  field: VaporFieldNodes,
  shape: Texture,
  point: Vector3Node,
  side: FloatNode,
): Part => {
  const along = point.x.sub(field.edgeApexMeters);
  const lengthMeters = max(field.edgeLengthMeters, 1e-3);

  const onWing = clamp(along, 0, field.edgeLengthMeters);
  const past = max(along.sub(field.edgeLengthMeters), 0);

  // Where along the edge's own path: its core, the surface under it, and how
  // far out the edge is there
  const path = shapeRow(shape, onWing.div(lengthMeters), 2);
  const vz = path.x;
  const reach = path.z;

  const vy = path.y
    .add(field.edgeHeight.mul(reach))
    .add(past.mul(field.sinAlpha.div(max(field.cosAlpha, 0.1))));

  const across = vec2(point.y.sub(vy), point.z.sub(vz));
  const radius2 = across.dot(across);

  const burst = smoothstep(
    field.edgeBurstMeters,
    field.edgeBurstMeters.add(lengthMeters.mul(BURST_LENGTH)),
    along,
  );

  const core = max(field.edgeCore.mul(reach), 0.02).mul(
    burst.mul(BURST_SWELL).add(1),
  );

  const leaving = exp(past.negate().div(lengthMeters.mul(0.3)));

  const strength = path.w
    .mul(sideLoading(field, vz.mul(side)))
    .mul(burst.mul(-BURST_LOSS).add(1))
    .mul(leaving);
  const core2 = core.mul(core);
  const near = core2.div(radius2.add(core2));

  const well = min(
    field.edgeWell.mul(strength).mul(strength),
    EDGE_MOST_DEFICIT,
  );
  const deficit = select(
    along.greaterThan(0),
    well.mul(near).mul(near),
    float(0),
  );

  const fogs = foggingRadius(field, well, core);
  const outside = sqrt(radius2)
    .sub(fogs)
    .add(max(along.negate(), 0))
    .add(max(past.sub(lengthMeters.mul(0.6)), 0))
    .mul(BOUND_SAFETY);

  return {
    deficit,
    outside: select(field.edgeBoundMeters.greaterThan(0), outside, float(FAR)),
    step: clamp(core.mul(0.4), 0.03, 1),
  };
};

/**
 * A leading-edge vortex at one point.
 * @param field The field
 * @param shape The wing's tables
 * @param point The point, z folded
 * @param side Which wing, +1 or -1: the point is folded
 * @returns The deficit, the distance outside its tube and the step
 * @example
 * ```tsx
 * import { type VaporFieldNodes, edgeVortex } from "@aeronautic/wing-vapor/nodes";
 * import type { Texture } from "three";
 * import { vec3 } from "three/tsl";
 *
 * declare const field: VaporFieldNodes;
 * declare const shape: Texture;
 *
 * const deficit = edgeVortex(field, shape, vec3(2, 0.5, 3));
 *
 * console.log(deficit);
 * ```
 */
export const edgeVortex = (
  field: VaporFieldNodes,
  shape: Texture,
  point: Vector3Node,
  side: FloatNode = float(1),
): Vector3Node => joined(edgePart(field, shape, point, side));
