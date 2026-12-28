import { roundWakeSigma } from "@aeronautic/core";

// The flare's smoke
// See docs/design/countermeasures.md

/**
 * Points a smoke trail keeps, its flare's head among them while it burns
 * @internal
 */
export const SMOKE_POINTS = 32;

/**
 * How many puffs its width asks for, to each σ of a trail as it is laid. It
 * widens after, and they come to be about the four an eddy each takes
 * @internal
 */
export const SMOKE_PUFFS_PER_WIDTH = 1.5;

/**
 * The thinnest smoke kept, as its optical depth through its middle
 * @internal
 */
export const SMOKE_FAINTEST = 0.02;

/**
 * Henyey and Greenstein's phase function.
 * @param cosine The cosine of the angle the light is turned through
 * @param asymmetry The asymmetry
 * @returns Per steradian
 * @example
 * ```tsx
 * import { henyeyGreenstein } from "@aeronautic/countermeasures/physics";
 *
 * const result = henyeyGreenstein(0.5, 0.7);
 *
 * console.log(result);
 * ```
 */
export const henyeyGreenstein = (cosine: number, asymmetry: number): number => {
  const g2 = asymmetry * asymmetry;
  const turned = Math.max(1 + g2 - 2 * asymmetry * cosine, 1e-6);

  // To the 3/2, by the root: thousands a frame, and a power is far slower
  return (1 - g2) / (4 * Math.PI * turned * Math.sqrt(turned));
};

/**
 * How wide the smoke has spread: stirred by the wake its flare left as the air
 * slowed it, then by the air's own turbulence.
 * @param sigma0Meters Its σ when laid
 * @param turbulenceSquareMetersPerCubicSecond The air's turbulence, its dissipation rate ε
 * @param ageSeconds How long since
 * @param pushCubicMetersPerSecond The flare's drag there over its speed and
 *   the air's density, m³/s: none by default
 * @returns σ, metres
 * @example
 * ```tsx
 * import { smokeSigma } from "@aeronautic/countermeasures/physics";
 *
 * const result = smokeSigma(0.2, 1e-3, 5, 0.7);
 *
 * console.log(result);
 * ```
 */
export const smokeSigma = (
  sigma0Meters: number,
  turbulenceSquareMetersPerCubicSecond: number,
  ageSeconds: number,
  pushCubicMetersPerSecond = 0,
): number => {
  const age = Math.max(ageSeconds, 0);
  const wake = roundWakeSigma(pushCubicMetersPerSecond, age);

  return Math.sqrt(
    sigma0Meters * sigma0Meters +
      wake * wake +
      0.5 * Math.max(turbulenceSquareMetersPerCubicSecond, 0) * age * age * age,
  );
};
