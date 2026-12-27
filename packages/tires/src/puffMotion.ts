import { STANDARD_GRAVITY } from "@aeronautic/core";

// How a puff moves and spreads once it has left the tire
// See docs/design/tires.md

/**
 * How fast a puff's σ grows with how far it goes: a thermal's radius grows by a
 * quarter of its path, and its σ is about half its radius.
 */
const ENTRAINMENT = 0.125;

/** The spread of a sheet of drops' directions, as σ over its path */
const SHEET_SPREAD = 0.08;

/** A puff on the ground is half hidden in it: its mean height, in σ */
const RESTING_SIGMAS = Math.sqrt(2 / Math.PI);

/** Where a puff is by now, from where it was thrown. */
export type PuffMotion = {
  /** How far along the way it was thrown, metres */
  travelMeters: number;

  /** How much of that throw's climb gravity has taken back, metres */
  fallenMeters: number;

  /** How wide it is, σ, metres */
  sigmaMeters: number;
};

/** How a puff of smoke or of mist starts. */
export type CloudStart = {
  sigmaMeters: number;
  speedMetersPerSecond: number;

  /** How fast what it carries settles */
  fallMetersPerSecond: number;
};

/**
 * A puff of smoke or mist: it takes in air as it goes, and its momentum, shared
 * with it, slows it. The air's turbulence then spreads it.
 * @param start How it started
 * @param ageSeconds How long ago
 * @param turbulenceSquareMetersPerCubicSecond The air's dissipation rate ε
 * @param target Where to write it
 * @returns The target
 * @example
 * ```tsx
 * import { moveCloud } from "@aeronautic/tires/physics";
 *
 * const smoke = moveCloud(
 *   { sigmaMeters: 0.1, speedMetersPerSecond: 20, fallMetersPerSecond: 0 },
 *   2,
 *   0.05,
 *   { travelMeters: 0, fallenMeters: 0, sigmaMeters: 0 },
 * );
 *
 * console.log(smoke.sigmaMeters);
 * ```
 * @hot
 */
export const moveCloud = (
  start: CloudStart,
  ageSeconds: number,
  turbulenceSquareMetersPerCubicSecond: number,
  target: PuffMotion,
): PuffMotion => {
  const { sigmaMeters, speedMetersPerSecond, fallMetersPerSecond } = start;
  const cubed = sigmaMeters * sigmaMeters * sigmaMeters;

  // u σ³ holds and dσ/dt = α u, so σ⁴ grows in proportion to the time
  const grown = Math.sqrt(
    Math.sqrt(
      cubed *
        (sigmaMeters + 4 * ENTRAINMENT * speedMetersPerSecond * ageSeconds),
    ),
  );

  target.travelMeters = (grown - sigmaMeters) / ENTRAINMENT;
  target.fallenMeters = fallMetersPerSecond * ageSeconds;
  target.sigmaMeters = Math.sqrt(
    grown * grown +
      0.5 *
        turbulenceSquareMetersPerCubicSecond *
        ageSeconds *
        ageSeconds *
        ageSeconds,
  );

  return target;
};

/**
 * A puff of drops, too heavy for the air to carry: thrown, slowed by the
 * square of their speed, and falling to their fall speed.
 * @param start How it started
 * @param ageSeconds How long ago
 * @param target Where to write it
 * @returns The target
 * @example
 * ```tsx
 * import { moveDrops } from "@aeronautic/tires/physics";
 *
 * const drops = moveDrops(
 *   { sigmaMeters: 0.1, speedMetersPerSecond: 20, fallMetersPerSecond: 6 },
 *   0.5,
 *   { travelMeters: 0, fallenMeters: 0, sigmaMeters: 0 },
 * );
 *
 * console.log(drops.travelMeters);
 * ```
 * @hot
 */
export const moveDrops = (
  start: CloudStart,
  ageSeconds: number,
  target: PuffMotion,
): PuffMotion => {
  const { sigmaMeters, speedMetersPerSecond, fallMetersPerSecond } = start;

  // The path a drop's drag stops it over, from the speed its weight holds
  const stopMeters =
    (fallMetersPerSecond * fallMetersPerSecond) / STANDARD_GRAVITY;

  target.travelMeters =
    stopMeters * Math.log1p((speedMetersPerSecond * ageSeconds) / stopMeters);
  target.fallenMeters =
    stopMeters *
    Math.log(Math.cosh((STANDARD_GRAVITY * ageSeconds) / fallMetersPerSecond));
  target.sigmaMeters = sigmaMeters + SHEET_SPREAD * target.travelMeters;

  return target;
};

/**
 * How high a puff that rests on the ground has its middle: half a Gaussian's
 * mean.
 * @param sigmaMeters Its width
 * @returns Metres
 * @example
 * ```tsx
 * import { restingHeight } from "@aeronautic/tires/physics";
 *
 * console.log(restingHeight(1)); // 0.8 m
 * ```
 * @hot
 */
export const restingHeight = (sigmaMeters: number): number =>
  RESTING_SIGMAS * sigmaMeters;
