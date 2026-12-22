import type { Vector3Node } from "@aeronautic/core";
import {
  clamp,
  length,
  vec2,
  max,
  pow,
  smoothstep,
  exp,
  log,
  select,
  float,
} from "three/tsl";
import {
  CONE_SHOCK_LEAN,
  CONE_SHOCK_THICKNESS,
  CONE_POCKET_LENGTH,
} from "../vaporConstants";
import {
  type VaporFieldNodes,
  type Part,
  karmanTsien,
  capped,
  FAR,
  joined,
} from "./fieldShared";
import { BOUND_SAFETY } from "./spans";

/**
 * The slender body's field at one point: the vapour cone.
 * @param field The field
 * @param point The point
 * @returns Its part of the field
 * @internal
 */
export const conePart = (field: VaporFieldNodes, point: Vector3Node): Part => {
  const xi = point.x.add(field.noseMeters).div(field.bodyLengthMeters);
  const along = clamp(xi, 1e-3, 1 - 1e-3);

  const radiusMeters = length(
    vec2(point.y.sub(field.bodyHeightMeters), point.z),
  );

  const bulge = max(along.mul(along.oneMinus()).mul(4), 1e-3);
  const radius = field.bodyRadiusMeters.mul(pow(bulge, 0.75));

  const shock = field.coneShock.add(
    radiusMeters.mul(CONE_SHOCK_LEAN).div(field.bodyLengthMeters),
  );
  const ahead = max(
    smoothstep(
      shock.sub(CONE_SHOCK_THICKNESS),
      shock.add(field.coneShockWidth),
      xi,
    ).oneMinus(),
    exp(
      max(xi.sub(shock), 0)
        .mul(field.bodyLengthMeters)
        .negate()
        .div(max(field.evaporationMeters, 1e-3)),
    ),
  );

  const pocket = smoothstep(shock.sub(CONE_POCKET_LENGTH), shock, xi);

  const reach = field.coneReachMeters.mul(pocket.mul(0.8).add(0.2));
  const lateral = log(reach.div(max(radiusMeters, radius)).add(1)).div(
    log(reach.div(max(radius, 1e-3)).add(1)),
  );

  const coefficient = karmanTsien(
    field.coneStrength.mul(pocket).negate(),
    field.coneBeta,
    field.coneKt,
  );

  const inside = xi.greaterThan(0).and(xi.lessThan(1));

  const deficit = select(
    inside,
    capped(coefficient.mul(field.coneScale).negate(), field.coneCap)
      .mul(lateral)
      .mul(lateral)
      .mul(ahead)
      .mul(field.coneFade),
    float(0),
  );

  const shockX = shock
    .add(field.coneShockWidth)
    .add(0.02)
    .mul(field.bodyLengthMeters)
    .sub(field.noseMeters);

  const outside = max(
    radiusMeters.sub(field.coneBoundMeters),
    max(field.noseMeters.negate().sub(point.x), point.x.sub(shockX)),
  ).mul(BOUND_SAFETY);

  return {
    deficit,
    outside: select(field.coneBoundMeters.greaterThan(0), outside, float(FAR)),
    step: clamp(field.coneBoundMeters.div(14), 0.1, 1.5),
  };
};

/**
 * The slender body's field at one point: the vapour cone.
 * @param field The field
 * @param point The point
 * @returns The deficit, the distance outside the cylinder it can fog in and
 *   the step
 * @example
 * ```tsx
 * import { type VaporFieldNodes, vaporCone } from "@aeronautic/wing-vapor/nodes";
 * import { vec3 } from "three/tsl";
 *
 * declare const field: VaporFieldNodes;
 *
 * const deficit = vaporCone(field, vec3(1, 2, 0));
 *
 * console.log(deficit);
 * ```
 */
export const vaporCone = (
  field: VaporFieldNodes,
  point: Vector3Node,
): Vector3Node => joined(conePart(field, point));
