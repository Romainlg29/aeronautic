import { roundWakeSigma } from "@aeronautic/core";

/**
 * What spreads a missile's smoke.
 */
export type SmokeSpread = {
  /** Its width as it leaves the nozzle, σ, metres */
  nozzleSigmaMeters: number;

  /** The motor's push on each metre of air over its density, m³/s */
  pushCubicMetersPerSecond: number;

  /** The air's turbulence, its dissipation rate ε, m²/s³ */
  turbulenceSquareMetersPerCubicSecond: number;
};

/**
 * How wide a missile's smoke has spread: first stirred by the push its motor
 * left in the air, whose wake grows as its age to the 1/3, then by the air's
 * own turbulence.
 * @param ageSeconds Seconds since it left the nozzle
 * @param spread What spreads it
 * @returns σ, metres
 * @example
 * ```tsx
 * import { missileSmokeSigma } from "@aeronautic/contrails/physics";
 *
 * const result = missileSmokeSigma(2, {
 *   nozzleSigmaMeters: 0.035,
 *   pushCubicMetersPerSecond: 11_830 / 700 / 1.225,
 *   turbulenceSquareMetersPerCubicSecond: 1e-3,
 * });
 *
 * console.log(result);
 * ```
 * @hot
 */
export const missileSmokeSigma = (
  ageSeconds: number,
  spread: Readonly<SmokeSpread>,
): number => {
  const age = Math.max(ageSeconds, 0);
  const wake = roundWakeSigma(spread.pushCubicMetersPerSecond, age);

  return Math.sqrt(
    spread.nozzleSigmaMeters * spread.nozzleSigmaMeters +
      wake * wake +
      0.5 *
        Math.max(spread.turbulenceSquareMetersPerCubicSecond, 0) *
        age *
        age *
        age,
  );
};
