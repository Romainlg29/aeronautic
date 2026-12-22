import { AIR_GAMMA } from "@aeronautic/core";
import {
  compressibilityBeta,
  karmanTsien,
  criticalPressure,
} from "../aerodynamics";
import {
  CONE_SHOCK_LEAN,
  CONE_SHOCK_THICKNESS,
  CONE_REACH,
  CONE_POCKET_LENGTH,
} from "../vaporConstants";
import { type VaporGeometry, type VaporField } from "../vaporTypes";
import { smoothstep } from "../math";
import { cappedDeficit } from "./wingSheet";

/**
 * The slender body's deficit at one point: the vapour cone.
 * @param field The field
 * @param x Aft
 * @param y Up
 * @param z Out along the span
 * @returns The deficit
 * @example
 * ```tsx
 * import { type VaporState, coneDeficit } from "@aeronautic/wing-vapor/physics";
 *
 * declare const state: VaporState;
 *
 * const result = coneDeficit(state, 1, 2, 0);
 *
 * console.log(result);
 * ```
 */
export const coneDeficit = (
  { field }: VaporGeometry,
  x: number,
  y: number,
  z: number,
): number => {
  if (field.coneStrength <= 0) {
    return 0;
  }

  const xi = (x + field.noseMeters) / field.bodyLengthMeters;

  if (xi <= 0 || xi >= 1) {
    return 0;
  }

  const radiusMeters = Math.hypot(y - field.bodyHeightMeters, z);
  const radius = bodyRadius(field, xi);

  const shock =
    field.coneShock + (CONE_SHOCK_LEAN * radiusMeters) / field.bodyLengthMeters;
  const ahead = Math.max(
    1 -
      smoothstep(
        shock - CONE_SHOCK_THICKNESS,
        shock + field.coneShockWidth,
        xi,
      ),
    Math.exp(
      (-Math.max(xi - shock, 0) * field.bodyLengthMeters) /
        Math.max(field.evaporationMeters, 1e-3),
    ),
  );

  // A transonic pocket keeps expanding until the shock that ends it: the
  // suction, and how far out it is felt, build towards the shock. Hence a
  // cone opening aft, soft at its front and hard at its back
  const pocket = conePocket(xi, shock);

  // Out past the body, felt further the nearer Mach one
  const beta = compressibilityBeta(field.mach);
  const reach =
    ((CONE_REACH * field.bodyLengthMeters) / beta) * (0.2 + 0.8 * pocket);
  const lateral =
    Math.log(1 + reach / Math.max(radiusMeters, radius)) /
    Math.log(1 + reach / Math.max(radius, 1e-3));

  const coefficient = karmanTsien(-field.coneStrength * pocket, field.mach);

  return (
    cappedDeficit(
      -(AIR_GAMMA / 2) * field.mach * field.mach * coefficient,
      field.mach,
    ) *
    lateral *
    lateral *
    ahead *
    field.coneFade
  );
};

/**
 * How far the flow round the body has expanded, from the shoulder to the
 * shock.
 * @param xi Along the body, 0 to 1
 * @param shock Where the shock stands, as a share of the body
 * @returns 0 at the start of the pocket, 1 at the shock
 * @internal
 */
export const conePocket = (xi: number, shock: number): number =>
  smoothstep(shock - CONE_POCKET_LENGTH, shock, xi);

/**
 * A slender body's peak suction, subsonic.
 *
 * Its suction is (R/L)² ln(L/R) times a constant, and Prandtl–Glauert's
 * affine stretch only puts β into the logarithm's argument: a body of
 * revolution is far less sensitive to compressibility than a wing, whose
 * suction goes as 1/β.
 * @param strength Its suction at low speed, as a pressure coefficient's size
 * @param ratio Its radius over its length
 * @param mach The Mach number
 * @returns The suction, as a pressure coefficient's size
 * @internal
 */
const slenderSuction = (
  strength: number,
  ratio: number,
  mach: number,
): number =>
  strength *
  (1 +
    Math.log(1 / compressibilityBeta(mach)) /
      Math.max(Math.log(1 / Math.max(ratio, 1e-3)), 1));

/**
 * The Mach number at which a slender body's peak suction first reaches
 * sonic: below it the flow round it is subsonic everywhere, and it has no
 * pocket and no shock.
 * @param strength Its suction at low speed
 * @param ratio Its radius over its length
 * @returns The critical Mach number
 * @internal
 */
export const bodyCriticalMach = (strength: number, ratio: number): number => {
  if (strength <= 0) {
    return 1;
  }

  let low = 0.3;
  let high = 1;

  for (let iteration = 0; iteration < 24; iteration++) {
    const middle = (low + high) / 2;

    if (-slenderSuction(strength, ratio, middle) > criticalPressure(middle)) {
      low = middle;
    } else {
      high = middle;
    }
  }

  return (low + high) / 2;
};

/**
 * The low-speed suction to hand the cone's Kármán–Tsien correction, for it
 * to make the body's suction at this Mach number.
 *
 * Without a pocket that is a slender body's; with its whole pocket grown,
 * Kármán–Tsien's transonic one, held finite by `MIN_BETA` and capped later
 * at `MAX_LOCAL_MACH`. Between, the two are mixed by how far it has grown.
 * @param strength Its suction at low speed
 * @param ratio Its radius over its length
 * @param mach The Mach number
 * @param growth How far its pocket has grown, 0 to 1
 * @returns The suction to correct, as a pressure coefficient's size
 * @internal
 */
export const coneStrength = (
  strength: number,
  ratio: number,
  mach: number,
  growth: number,
): number => {
  if (strength <= 0) {
    return 0;
  }

  const slender = -slenderSuction(strength, ratio, mach);
  const transonic = karmanTsien(-strength, mach);
  const wanted = slender + (transonic - slender) * growth;

  // Kármán–Tsien, C_p = C_p0 / (β + k C_p0), turned round for C_p0
  const beta = compressibilityBeta(mach);
  const k = (mach * mach) / (2 * (1 + beta));

  return -(wanted * beta) / (1 - k * wanted);
};

/**
 * A Sears–Haack body's radius: the least drag for its volume, and close to
 * what an area-ruled fighter's cross-sections add up to.
 * @param field The field
 * @param xi Along the body, 0 to 1
 * @returns The radius, in metres
 * @internal
 */
export const bodyRadius = (field: VaporField, xi: number): number =>
  field.bodyRadiusMeters * Math.max(4 * xi * (1 - xi), 0) ** 0.75;
