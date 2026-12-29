import { STANDARD_GRAVITY } from "@aeronautic/core";

// How much water a wind tears off the sea, and what it does to the light
// See docs/design/wing-vapor.md, "The spray a low pass lifts"

const WATER_KILOGRAMS_PER_CUBIC_METER = 1000;

/** Air's dynamic viscosity on a standard day, Pa s */
const AIR_VISCOSITY = 1.81e-5;

/** White's constant, for what a wind drives along a surface */
const DRIVEN = 2.61;

/** Turbulent skin friction under a wall jet: u* over the wind along it */
const FRICTION_SHARE = 0.05;

/** How readily the sea gives up its water. */
export type SeaSurface = {
  /**
   * The friction velocity spume starts to tear off at, metres per second: 0.35
   * is about a 10 m/s wind over the open sea
   */
  thresholdMetersPerSecond: number;

  /** What goes up over what is driven along, per metre. An estimate */
  liftPerMeter: number;
};

/**
 * How much water a wind along the sea lifts off it.
 * @param windMetersPerSecond The wind over the water
 * @param surface How readily the sea gives it up
 * @param densityKilogramsPerCubicMeter The air's density
 * @returns Kilograms per square metre a second
 * @example
 * ```tsx
 * import { liftedSpray } from "@aeronautic/wing-vapor/physics";
 *
 * const sea = { thresholdMetersPerSecond: 0.35, liftPerMeter: 0.05 };
 *
 * console.log(liftedSpray(20, sea, 1.225)); // about 0.02
 * ```
 * @hot
 */
export const liftedSpray = (
  windMetersPerSecond: number,
  { thresholdMetersPerSecond, liftPerMeter }: SeaSurface,
  densityKilogramsPerCubicMeter: number,
): number => {
  const friction = FRICTION_SHARE * Math.abs(windMetersPerSecond);
  const over = friction - thresholdMetersPerSecond;

  if (!(over > 0)) return 0;

  const both = friction + thresholdMetersPerSecond;
  const driven =
    (DRIVEN * densityKilogramsPerCubicMeter * over * both * both) /
    STANDARD_GRAVITY;

  return liftPerMeter * driven;
};

/**
 * How fast a drop of spray falls, its drag as Schiller and Naumann measured.
 * @param dropMeters How big across it is
 * @param densityKilogramsPerCubicMeter The air's density
 * @returns Metres per second
 * @example
 * ```tsx
 * import { sprayFallSpeed } from "@aeronautic/wing-vapor/physics";
 *
 * console.log(sprayFallSpeed(150e-6, 1.225)); // about 0.5
 * ```
 */
export const sprayFallSpeed = (
  dropMeters: number,
  densityKilogramsPerCubicMeter: number,
): number => {
  const slow =
    (WATER_KILOGRAMS_PER_CUBIC_METER * STANDARD_GRAVITY * dropMeters ** 2) /
    (18 * AIR_VISCOSITY);
  const reynoldsPerSpeed =
    (densityKilogramsPerCubicMeter * dropMeters) / AIR_VISCOSITY;
  let low = 0;
  let high = slow;

  for (let halving = 0; halving < 40; halving++) {
    const middle = (low + high) / 2;
    const drag = middle * (1 + 0.15 * (reynoldsPerSpeed * middle) ** 0.687);

    if (drag < slow) low = middle;
    else high = middle;
  }

  return high;
};

/**
 * The light a kilogram of spray stops: twice its drops' shadow.
 * @param dropMeters How big across they are
 * @returns Square metres per kilogram
 * @example
 * ```tsx
 * import { sprayExtinction } from "@aeronautic/wing-vapor/physics";
 *
 * console.log(sprayExtinction(150e-6)); // 20
 * ```
 */
export const sprayExtinction = (dropMeters: number): number =>
  3 / (WATER_KILOGRAMS_PER_CUBIC_METER * Math.max(dropMeters, 1e-7));
