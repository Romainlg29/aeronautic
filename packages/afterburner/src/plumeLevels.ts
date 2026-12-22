// What a jet is, worked out from the nozzle and the gas, as pure functions
// See docs/design/afterburner.md

/**
 * The full treatment: marched, turbulent, with the shock train resolved.
 */
export const PLUME_LOD_NEAR = 0;

/**
 * Still marched, but laminar and with fewer steps.
 */
export const PLUME_LOD_MID = 1;

/**
 * One analytic sample through the thickest part, and no marching at all.
 */
export const PLUME_LOD_FAR = 2;

/**
 * Not drawn: the instance is collapsed before it reaches the rasterizer.
 */
export const PLUME_LOD_CULLED = 3;

/**
 * How much of the screen's height a plume covers, end to end.
 * @param lengthMeters How far the flame reaches
 * @param distanceMeters How far the nozzle is from the camera
 * @param screenScale Metres one screen height covers at one metre out
 * @returns The share of the screen height it spans, 0 to 1
 * @example
 * ```tsx
 * import { plumeScreenSpan } from "@aeronautic/afterburner/physics";
 *
 * const result = plumeScreenSpan(12, 400, 1.2);
 *
 * console.log(result);
 * ```
 */
export const plumeScreenSpan = (
  lengthMeters: number,
  distanceMeters: number,
  screenScale: number,
): number => {
  // Standing inside the plume, which is as large on screen as anything gets
  if (distanceMeters <= 0 || screenScale <= 0) {
    return Infinity;
  }

  return lengthMeters / (distanceMeters * screenScale);
};

/**
 * Where each of the plume's tiers ends.
 * @internal
 */
export type PlumeLodLimits = {
  /** Below this share of the screen it is not drawn */
  minScreenFraction: number;

  /** Past this the turbulence is dropped */
  detailDistanceMeters: number;

  /** And past this the marching is dropped with it */
  cheapDistanceMeters: number;
};

/**
 * Which of the four ways to draw one plume.
 * @param lengthMeters How far the plume reaches at its current throttle
 * @param distanceMeters How far the nozzle is from the camera
 * @param screenScale Metres one screen height covers at one metre out
 * @param limits Where each tier ends: the batch itself has them
 * @returns One of the `PLUME_LOD_*` tiers
 * @example
 * ```tsx
 * import { type PlumeLodLimits, plumeLod } from "@aeronautic/afterburner/physics";
 *
 * declare const limits: PlumeLodLimits;
 *
 * const result = plumeLod(12, 400, 1.2, limits);
 *
 * console.log(result);
 * ```
 */
export const plumeLod = (
  lengthMeters: number,
  distanceMeters: number,
  screenScale: number,
  limits: PlumeLodLimits,
): number => {
  // An engine that is not running, which is not a distance question at all
  if (lengthMeters <= 0) {
    return PLUME_LOD_CULLED;
  }

  // Answered before the distance tiers
  // So a plume too small to read is culled however near it happens to be
  if (
    plumeScreenSpan(lengthMeters, distanceMeters, screenScale) <
    limits.minScreenFraction
  ) {
    return PLUME_LOD_CULLED;
  }

  if (distanceMeters > limits.cheapDistanceMeters) {
    return PLUME_LOD_FAR;
  }

  if (distanceMeters > limits.detailDistanceMeters) {
    return PLUME_LOD_MID;
  }

  return PLUME_LOD_NEAR;
};
