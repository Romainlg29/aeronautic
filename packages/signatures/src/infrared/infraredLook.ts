const { fround, sqrt } = Math;

/**
 * How brightly an aircraft shines toward one side, in watts per steradian of
 * one band, before the air between has taken its part.
 */
export type InfraredLook = {
  /** All of it */
  wattsPerSteradian: number;

  /** Of it the skin's, over what is behind the aircraft */
  skinWattsPerSteradian: number;

  /** Of it what is seen up the nozzles */
  engineWattsPerSteradian: number;

  /** Of it the exhaust's */
  plumeWattsPerSteradian: number;
};

/**
 * How far away a seeker finds a source, from how brightly it shines. In clear
 * air the range goes with the square root.
 * @param wattsPerSteradian How brightly it shines in the seeker's band: an
 *   `InfraredLook`'s, or a flare's
 * @param referenceMeters How far away the seeker finds the reference source
 * @param referenceWattsPerSteradian How brightly that one shines
 * @returns The range, in meters
 * @example
 * ```ts
 * import { infraredDetectionRangeMeters } from "@aeronautic/signatures";
 *
 * // A seeker that finds 100 W/sr at 5 km finds 400 W/sr at 10 km
 * infraredDetectionRangeMeters(400, 5_000, 100);
 * ```
 * @hot
 */
export const infraredDetectionRangeMeters = (
  wattsPerSteradian: number,
  referenceMeters: number,
  referenceWattsPerSteradian: number,
): number =>
  fround(
    fround(referenceMeters) *
      fround(
        sqrt(
          fround(
            fround(wattsPerSteradian) / fround(referenceWattsPerSteradian),
          ),
        ),
      ),
  );
