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

/** Seen closer to edge on than this slope, a blade grows no wider */
export const STEEPEST_LOOK = 4;

/** A blade's pitch is given here, as a share of the radius */
export const PITCH_STATION = 0.75;

/**
 * How much of its chord a pitched blade covers of the disc, seen from a side:
 * the coming blades of a propeller look wide, and the going ones thin.
 * @param pitchRadians How far the blade is turned to the disc there
 * @param lookSlope How far the line of sight runs along the blade's way for
 *   each metre it goes down through the disc
 * @returns The share, over one where it is seen face on
 * @hot
 * @example
 * ```tsx
 * import { seenChord } from "@aeronautic/rotor/physics";
 *
 * console.log(seenChord(0.4, 0)); // cos 0.4, seen down the axis
 * ```
 */
export const seenChord = (pitchRadians: number, lookSlope: number): number => {
  const slope = Math.min(Math.max(lookSlope, -STEEPEST_LOOK), STEEPEST_LOOK);

  return Math.abs(Math.cos(pitchRadians) + Math.sin(pitchRadians) * slope);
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
