import { exposureEv100 } from "@aeronautic/core";

// Every number here is a visual estimate, not a measurement of a real gun
// See docs/design/gunfire.md

/**
 * How the gun fires.
 */
export type GunfireRate = {
  /** Rounds a minute, from each muzzle */
  roundsPerMinute: number;

  /** One round in how many is a tracer. 0 draws none: no round glows */
  tracerEvery: number;
};

/**
 * What a tracer looks like.
 */
export type GunfireTracer = {
  /** How fast one leaves the muzzle, over the aircraft's own speed, m/s */
  tracerSpeedMetersPerSecond: number;

  /** How long the air takes to halve its speed, seconds */
  tracerHalfSpeedSeconds: number;

  /** How long one burns, and how long `stopRound` follows any round, seconds */
  tracerSeconds: number;

  /** How bright it is, candela */
  tracerCandelas: number;

  /** Its colour, linear. Its brightness is `tracerCandelas`' */
  tracerColor: readonly [number, number, number];

  /** How wide its light is, a Gaussian's σ, metres */
  tracerRadiusMeters: number;

  /** How far off the aim the rounds scatter, a Gaussian's σ, radians */
  dispersionRadians: number;

  /**
   * How long the camera's shutter is open, seconds of real time: a tracer's
   * streak. In slow motion the streak is shorter, as on film
   */
  shutterSeconds: number;
};

/**
 * What the muzzle flash looks like.
 */
export type GunfireFlash = {
  /** How long each round's flash lasts, seconds */
  flashSeconds: number;

  /** How bright it is while it lasts, candela */
  flashCandelas: number;

  /** Its temperature, kelvin: its colour */
  flashTemperatureKelvin: number;

  /** How far it reaches ahead of the muzzle, metres */
  flashLengthMeters: number;

  /** How wide it is, a Gaussian's σ, metres */
  flashRadiusMeters: number;
};

/**
 * What the smoke looks like.
 */
export type GunfireSmoke = {
  /** The light a second of fire's smoke stops, as an area, m²/s. 0 is none */
  smokeSquareMetersPerSecond: number;

  /** How wide it leaves the muzzle, a Gaussian's σ, metres */
  smokeRadiusMeters: number;

  /** What share of the light it stops is scattered, not absorbed: 0 to 1 */
  smokeAlbedo: number;
};

/**
 * How the aircraft moves through the air, and the day.
 */
export type GunfireAir = {
  /** True airspeed, m/s */
  airspeedMetersPerSecond: number;

  /** The angle of the nose over the oncoming air, radians */
  angleOfAttackRadians: number;

  /** How far the oncoming air comes from the right, radians */
  sideslipRadians: number;

  /** Metres above sea level: how thick the haze is */
  altitudeMeters: number;

  /** How far a black target is seen, metres */
  visibilityMeters: number;

  /** The air's dissipation rate ε, m²/s³: how fast it spreads the smoke */
  turbulenceSquareMetersPerCubicSecond: number;
};

/**
 * The exposure, the eye, and the light on the smoke.
 */
export type GunfireLook = {
  /** The scene's value for 1 cd/m²: see core's `exposureEv100` */
  exposure: number;

  /** The observer's age, years: older eyes see more glare */
  ageYears: number;

  /** The observer's eyes: 0 very dark, 0.5 brown, 1 blue */
  pigmentation: number;

  /** Towards the sun, in world space */
  sunDirection: readonly [number, number, number];

  /** The sun's colour, linear, and brightness, in the scene's light units */
  sunColor: readonly [number, number, number];
  sunIntensity: number;

  /** The sky's light, the same from every direction, as the sun's */
  skyColor: readonly [number, number, number];
  skyIntensity: number;
};

/**
 * What can change as the aircraft flies. Each one left out is at its default.
 */
export type GunfireSettings = Partial<
  GunfireRate &
    GunfireTracer &
    GunfireFlash &
    GunfireSmoke &
    GunfireAir &
    GunfireLook & {
      /** How fast its clock runs. 1 by default, real time */
      timeScale: number;
    }
>;

/**
 * The exposure, the eye and the light at their defaults: dusk, and no sun.
 * @internal
 */
export const defaultGunfireLook = (): GunfireLook => ({
  exposure: exposureEv100(8),
  ageYears: 25,
  pigmentation: 0.5,
  sunDirection: [0.4, 0.8, 0.3],
  sunColor: [1, 0.96, 0.9],
  sunIntensity: 0,
  skyColor: [0.55, 0.68, 0.9],
  skyIntensity: 0,
});

/**
 * Every setting at its default. They are visual estimates, chosen by eye,
 * and not any real gun's numbers.
 * @returns A new object
 * @example
 * ```tsx
 * import { defaultGunfireSettings } from "@aeronautic/gunfire";
 *
 * console.log(defaultGunfireSettings().tracerEvery); // 5
 * ```
 */
export const defaultGunfireSettings = (): Required<GunfireSettings> => ({
  roundsPerMinute: 2500,
  tracerEvery: 5,
  tracerSpeedMetersPerSecond: 1000,
  tracerHalfSpeedSeconds: 2,
  tracerSeconds: 2,
  tracerCandelas: 200,
  tracerColor: [1, 0.3, 0.08],
  tracerRadiusMeters: 0.012,
  dispersionRadians: 0.002,
  shutterSeconds: 1 / 250,
  flashSeconds: 0.004,
  flashCandelas: 20_000,
  flashTemperatureKelvin: 2400,
  flashLengthMeters: 1.2,
  flashRadiusMeters: 0.16,
  smokeSquareMetersPerSecond: 60,
  smokeRadiusMeters: 0.25,
  smokeAlbedo: 0.85,
  airspeedMetersPerSecond: 250,
  angleOfAttackRadians: 0,
  sideslipRadians: 0,
  altitudeMeters: 1000,
  visibilityMeters: 23_000,
  turbulenceSquareMetersPerCubicSecond: 1e-3,
  ...defaultGunfireLook(),
  timeScale: 1,
});
