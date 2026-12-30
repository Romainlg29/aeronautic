const { fround, max, sqrt } = Math;

/** What a radar gets back from one side of an aircraft. */
export type RadarLook = {
  /** The mean over the band and over about a degree of directions */
  squareMeters: number;

  /**
   * How much it flickers as the aircraft turns by fractions of a degree: the
   * variance over the square of the mean. 0 is steady, 1 is Swerling 1.
   */
  fluctuation: number;
};

/**
 * How far away a radar finds an aircraft, from what it gets back from it. The
 * range goes with the fourth root of the cross-section.
 * @param look What it gets back, from `RadarCrossSection.look`
 * @param referenceMeters How far away the radar finds the reference target
 * @param referenceSquareMeters The reference target's cross-section
 * @returns The range, in meters
 * @example
 * ```ts
 * import { radarDetectionRangeMeters } from "@aeronautic/signatures";
 *
 * // A radar that finds 1 m² at 20 km finds 16 m² at 40 km
 * radarDetectionRangeMeters({ squareMeters: 16, fluctuation: 0 }, 20_000, 1);
 * ```
 * @hot
 */
export const radarDetectionRangeMeters = (
  look: RadarLook,
  referenceMeters: number,
  referenceSquareMeters: number,
): number => {
  const ratio = fround(look.squareMeters / fround(referenceSquareMeters));

  return fround(fround(referenceMeters) * fround(sqrt(fround(sqrt(ratio)))));
};

/**
 * One scan of an aircraft whose echo flickers. The mean over many scans is the
 * look's `squareMeters`.
 * @param look What a radar gets back, from `RadarCrossSection.look`
 * @param standardNormal A new random number for each scan, of a normal
 *   distribution of mean 0 and variance 1
 * @returns The cross-section of this scan, in square meters
 * @example
 * ```ts
 * import { radarFlickerSquareMeters } from "@aeronautic/signatures";
 *
 * const standardNormal =
 *   Math.sqrt(-2 * Math.log(1 - Math.random())) *
 *   Math.cos(2 * Math.PI * Math.random());
 *
 * radarFlickerSquareMeters({ squareMeters: 2, fluctuation: 1 }, standardNormal);
 * ```
 * @hot
 */
export const radarFlickerSquareMeters = (
  look: RadarLook,
  standardNormal: number,
): number => {
  // Wilson and Hilferty's cube, for a gamma distribution
  const ninth = fround(look.fluctuation / 9);
  const spread = fround(fround(standardNormal) * fround(sqrt(ninth)));
  const root = max(fround(fround(1 - ninth) + spread), 0);

  return fround(fround(fround(look.squareMeters * root) * root) * root);
};
