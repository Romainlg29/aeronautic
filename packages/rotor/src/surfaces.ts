// What a rotor's outwash lifts, by what the ground is made of
// See docs/design/rotor.md

/** What a surface is made of, and how readily it is lifted. */
export type RotorSurface = {
  /** How big across the grains that stay in the air are, metres */
  grainMeters: number;

  /** What a grain weighs, kilograms per cubic metre */
  grainKilogramsPerCubicMeter: number;

  /** The friction velocity it starts to lift at, metres per second */
  thresholdMetersPerSecond: number;

  /**
   * What goes up over what blows along, per metre: Marticorena and
   * Bergametti's α, which climbs tenfold for 7 % more clay
   */
  liftPerMeter: number;

  /** How much of the light it meets a grain scatters, linear RGB */
  albedo: readonly [number, number, number];

  /** How far forward it scatters it, Henyey and Greenstein's g */
  asymmetry: number;

  /** How much of the light the ground itself sends back up into the cloud */
  groundReflectance: number;
};

/** What makes grains hold together, N/m: Kok and Renno's fit */
const COHESION_NEWTONS_PER_METER = 2.9e-4;

/** Shao and Lu's threshold constant, squared */
const THRESHOLD_SQUARED = 0.0123;

const SEA_LEVEL_DENSITY = 1.225;
const GRAVITY = 9.80665;

/**
 * The friction velocity at which wind starts to lift loose grains, by Shao
 * and Lu: their weight sets it above a tenth of a millimetre, their cohesion
 * below.
 * @param grainMeters How big across the grains that move first are
 * @param grainKilogramsPerCubicMeter What they weigh
 * @returns The friction velocity, metres per second, in sea level's air
 * @example
 * ```tsx
 * import { liftThreshold } from "@aeronautic/rotor/physics";
 *
 * console.log(liftThreshold(100e-6, 2650)); // about 0.23
 * ```
 */
export const liftThreshold = (
  grainMeters: number,
  grainKilogramsPerCubicMeter: number,
): number =>
  Math.sqrt(
    THRESHOLD_SQUARED *
      ((grainKilogramsPerCubicMeter * GRAVITY * grainMeters) /
        SEA_LEVEL_DENSITY +
        COHESION_NEWTONS_PER_METER / (SEA_LEVEL_DENSITY * grainMeters)),
  );

/**
 * What goes up for what blows along the ground, by its clay: Marticorena and
 * Bergametti's 10^(13.4 c - 6) per centimetre, measured up to 20 %.
 * @param clayShare How much of the soil is clay, 0 to 0.2
 * @returns Per metre
 * @example
 * ```tsx
 * import { liftedByClay } from "@aeronautic/rotor/physics";
 *
 * console.log(liftedByClay(0.1)); // about 0.0022
 * ```
 */
export const liftedByClay = (clayShare: number): number =>
  100 * 10 ** (13.4 * Math.min(Math.max(clayShare, 0), 0.2) - 6);

/** Surfaces, by name. `dust` is the default. */
export const ROTOR_SURFACE = {
  // Desert silt, its saltating grains a tenth of a millimetre across
  dust: {
    grainMeters: 20e-6,
    grainKilogramsPerCubicMeter: 2650,
    thresholdMetersPerSecond: liftThreshold(100e-6, 2650),
    liftPerMeter: liftedByClay(0.19),
    albedo: [0.93, 0.83, 0.68],
    asymmetry: 0.7,
    groundReflectance: 0.3,
  },

  // A beach's: grains that fall back, and little fine enough to stay up
  sand: {
    grainMeters: 90e-6,
    grainKilogramsPerCubicMeter: 2650,
    thresholdMetersPerSecond: liftThreshold(200e-6, 2650),
    liftPerMeter: liftedByClay(0.19),
    albedo: [0.96, 0.87, 0.72],
    asymmetry: 0.75,
    groundReflectance: 0.4,
  },

  // Fresh and dry. Its lift is an estimate
  snow: {
    grainMeters: 90e-6,
    grainKilogramsPerCubicMeter: 900,
    thresholdMetersPerSecond: 0.2,
    liftPerMeter: 0.05,
    albedo: [0.99, 0.99, 0.99],
    asymmetry: 0.8,
    groundReflectance: 0.8,
  },

  // Spume torn off the sea, from a 10 m/s wind up (Andreas, 1998). Its lift
  // is an estimate
  water: {
    grainMeters: 150e-6,
    grainKilogramsPerCubicMeter: 1000,
    thresholdMetersPerSecond: 0.35,
    liftPerMeter: 0.05,
    albedo: [0.99, 0.99, 0.99],
    asymmetry: 0.8,
    groundReflectance: 0.06,
  },

  // Concrete, a deck, wet grass: nothing to lift
  hard: {
    grainMeters: 20e-6,
    grainKilogramsPerCubicMeter: 2650,
    thresholdMetersPerSecond: Number.POSITIVE_INFINITY,
    liftPerMeter: 0,
    albedo: [1, 1, 1],
    asymmetry: 0.7,
    groundReflectance: 0.2,
  },
} as const satisfies Record<string, RotorSurface>;

/** A surface's name. */
export type SurfaceName = keyof typeof ROTOR_SURFACE;

/**
 * A surface by name, or over dust.
 * @param surface A name, or the numbers to change
 * @returns The surface
 * @example
 * ```tsx
 * import { resolveSurface } from "@aeronautic/rotor";
 *
 * console.log(resolveSurface("water").grainMeters);
 * ```
 */
export const resolveSurface = (
  surface: SurfaceName | Partial<RotorSurface>,
): RotorSurface =>
  typeof surface === "string"
    ? ROTOR_SURFACE[surface]
    : { ...ROTOR_SURFACE.dust, ...surface };
