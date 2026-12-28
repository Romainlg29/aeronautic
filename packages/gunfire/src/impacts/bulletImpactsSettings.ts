import { defaultGunfireLook, type GunfireLook } from "../gunfireSettings";

// Every number here is a visual estimate, not a measurement of a real round
// See docs/design/gunfire.md, "What a round hits"

/**
 * What a hit on metal looks like.
 */
export type ImpactSparks = {
  /** How bright the flash of the hit is, candela. 0 is none */
  hitFlashCandelas: number;

  /** How long that flash lasts, seconds */
  hitFlashSeconds: number;

  /** How wide it is, a Gaussian's σ, metres */
  hitFlashRadiusMeters: number;

  /** How bright each spark is as it leaves, candela */
  sparkCandelas: number;

  /** How long the longest lasts, seconds */
  sparkSeconds: number;

  /** How fast the fastest leaves, m/s */
  sparkSpeedMetersPerSecond: number;

  /** Their temperature, and the flash's, kelvin: their colour */
  sparkTemperatureKelvin: number;

  /** The light a hit's puff of smoke stops, as an area, m². 0 is none */
  puffSquareMeters: number;
};

/**
 * What a hit on the ground looks like.
 */
export type ImpactDust = {
  /** How high the dust is thrown, metres */
  dustHeightMeters: number;

  /** How long it stays, seconds */
  dustSeconds: number;

  /** The light a hit's dust stops, as an area, m² */
  dustSquareMeters: number;

  /** The soil's colour, linear: how much light it gives back */
  dustColor: readonly [number, number, number];
};

/**
 * What a hit on water looks like.
 */
export type ImpactSplash = {
  /** How high the water is thrown, metres. It falls back by its own weight */
  splashHeightMeters: number;

  /** The light a hit's water stops, as an area, m² */
  splashSquareMeters: number;

  /** The spray's colour, linear: how much light it gives back */
  splashColor: readonly [number, number, number];
};

/**
 * The air the hits are in, and the day.
 */
export type ImpactAir = {
  /** Which way the air moves in the scene, m/s, world axes */
  windMetersPerSecond: readonly [number, number, number];

  /** The air's dissipation rate ε, m²/s³: how fast it spreads the dust */
  turbulenceSquareMetersPerCubicSecond: number;

  /** Metres above sea level: how thick the haze is */
  altitudeMeters: number;

  /** How far a black target is seen, metres */
  visibilityMeters: number;
};

/**
 * What can change between hits. Each one left out is at its default.
 */
export type BulletImpactsSettings = Partial<
  ImpactSparks &
    ImpactDust &
    ImpactSplash &
    ImpactAir &
    GunfireLook & {
      /**
       * How long the camera's shutter is open, seconds of real time: a
       * spark's streak
       */
      shutterSeconds: number;

      /** How fast its clock runs. 1 by default, real time */
      timeScale: number;
    }
>;

/**
 * Every setting at its default. They are visual estimates, chosen by eye.
 * @returns A new object
 * @example
 * ```tsx
 * import { defaultBulletImpactsSettings } from "@aeronautic/gunfire";
 *
 * console.log(defaultBulletImpactsSettings().splashHeightMeters); // 4
 * ```
 */
export const defaultBulletImpactsSettings =
  (): Required<BulletImpactsSettings> => ({
    hitFlashCandelas: 6000,
    hitFlashSeconds: 0.05,
    hitFlashRadiusMeters: 0.12,
    sparkCandelas: 60,
    sparkSeconds: 0.5,
    sparkSpeedMetersPerSecond: 45,
    sparkTemperatureKelvin: 2300,
    puffSquareMeters: 0.5,
    dustHeightMeters: 3,
    dustSeconds: 3,
    dustSquareMeters: 7,
    dustColor: [0.45, 0.32, 0.18],
    splashHeightMeters: 4,
    splashSquareMeters: 4,
    splashColor: [0.9, 0.93, 0.95],
    windMetersPerSecond: [0, 0, 0],
    turbulenceSquareMetersPerCubicSecond: 1e-2,
    altitudeMeters: 0,
    visibilityMeters: 23_000,
    ...defaultGunfireLook(),

    // Dust with no light on it is black: these start by day, as contrails do
    sunIntensity: 3,
    skyIntensity: 1,
    shutterSeconds: 1 / 60,
    timeScale: 1,
  });
