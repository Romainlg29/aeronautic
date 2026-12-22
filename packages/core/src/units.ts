// Angles. Every angle the libraries take is in radians; these are for
// writing them in degrees

const RADIANS_PER_DEGREE = Math.PI / 180;

/**
 * Degrees, in radians: `rotation={[0, degreesToRadians(90), 0]}`.
 * @param degrees The angle in degrees
 * @returns It in radians
 * @example
 * ```tsx
 * import { degreesToRadians } from "@aeronautic/core";
 *
 * const pitch = degreesToRadians(15);
 *
 * console.log(pitch);
 * ```
 */
export const degreesToRadians = (degrees: number): number =>
  degrees * RADIANS_PER_DEGREE;

/**
 * Radians, in degrees, for a readout: `radiansToDegrees(flight.values.angleOfAttackRadians)`.
 * @param radians The angle in radians
 * @returns It in degrees
 * @example
 * ```tsx
 * import { radiansToDegrees } from "@aeronautic/core";
 *
 * radiansToDegrees(Math.PI); // 180
 * ```
 */
export const radiansToDegrees = (radians: number): number =>
  radians / RADIANS_PER_DEGREE;
