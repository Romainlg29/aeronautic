// What a shutter sees of turning blades: how long each point was covered
// See docs/design/rotor.md

/**
 * How much of the blades round a circle is behind a point, summed from the
 * first: a square wave's integral, in blades.
 * @hot
 */
const summed = (blades: number, half: number): number => {
  const whole = Math.floor(blades + 0.5);
  const within = blades - whole;

  return whole * 2 * half + Math.min(Math.max(within, -half), half);
};

/**
 * What share of the exposure a point of the disc is behind a blade: exact,
 * whether the blades stand still or pass many times over.
 * @param azimuthRadians Where the point is round the disc, from the nearest
 *   blade as the shutter opens
 * @param sweptRadians How far the rotor turns while it is open
 * @param blades How many blades
 * @param halfWidthRadians Half a blade's width there, seen from the hub
 * @returns 0 to 1
 * @hot
 * @example
 * ```tsx
 * import { bladeCoverage } from "@aeronautic/rotor/physics";
 *
 * // Half way out, over a sixth of a turn
 * console.log(bladeCoverage(0.2, Math.PI / 3, 4, 0.06));
 * ```
 */
export const bladeCoverage = (
  azimuthRadians: number,
  sweptRadians: number,
  blades: number,
  halfWidthRadians: number,
): number => {
  const scale = blades / (2 * Math.PI);
  const from = azimuthRadians * scale;
  const swept = Math.max(sweptRadians * scale, 1e-4);
  const half = Math.min(halfWidthRadians * scale, 0.5);

  return (summed(from, half) - summed(from - swept, half)) / swept;
};
