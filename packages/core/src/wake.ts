import { AIR_CP, standardAtmosphere } from "./atmosphere";
import { STANDARD_GRAVITY } from "./gravity";

// The vortex pair a wing leaves behind it, and how it sinks
// See docs/design/contrails.md, "Where the exhaust goes"

/**
 * The upper troposphere's eddy dissipation rate, m²/s³: Unterstrasser's
 * reference case for cruise levels, weakly turbulent (Unterstrasser et al.,
 * "Dispersion of an aircraft wake: the vortex phase", ACP 14, 2014).
 */
export const CRUISE_EDDY_DISSIPATION_SQUARE_METERS_PER_CUBIC_SECOND = 1e-7;

/**
 * How long a vortex pair lives before the Crow instability links it, in its
 * own time b₀ / w₀: Crow and Bate's solution for the time to link in
 * turbulence, as Sarpkaya (1998) fitted it, against the turbulence's
 * strength ε* = (ε b₀)^⅓ / w₀.
 * @param epsilonStar The turbulence, against the pair's descent
 * @returns The time to link, in b₀ / w₀
 * @example
 * ```tsx
 * import { linkTime } from "@aeronautic/core";
 *
 * const result = linkTime(0.1);
 *
 * console.log(result);
 * ```
 */
export const linkTime = (epsilonStar: number): number => {
  const epsilon = Math.max(epsilonStar, 0);

  if (epsilon < 0.001) return 9;
  if (epsilon < 0.0121) return -180 * epsilon + 9.18;
  if (epsilon > 0.2535) return 0.8039 * epsilon ** (-3 / 4);

  // T^¼ exp(-0.7 T) = ε*, falling in T over [2.25, 7]: halved to the root
  let low = 2.25;
  let high = 7;

  for (let step = 0; step < 40; step++) {
    const middle = (low + high) / 2;

    if (middle ** 0.25 * Math.exp(-0.7 * middle) > epsilon) {
      low = middle;
    } else {
      high = middle;
    }
  }

  return (low + high) / 2;
};

/**
 * An aircraft's wake: its vortex pair, and how it sinks.
 */
export type Wake = {
  /** How far apart the two vortices are, metres: π/4 of the span */
  spacingMeters: number;

  /** The circulation round each, m²/s */
  circulationSquareMetersPerSecond: number;

  /**
   * How fast the pair sinks, at first, m/s. Negative, it rises: the lift
   * was down
   */
  descentMetersPerSecond: number;

  /** How long it lives before it links and breaks up, seconds */
  lifetimeSeconds: number;

  /**
   * The air's buoyancy frequency, the Brunt–Väisälä frequency, rad/s: how
   * hard the stratification pushes a parcel back
   */
  buoyancyRadiansPerSecond: number;
};

/**
 * The air's Brunt–Väisälä frequency at an altitude, from the standard
 * atmosphere's lapse rate: about 0.012 rad/s under the tropopause, 0.02 above.
 * @param altitudeMeters Metres above sea level
 * @param temperatureOffsetKelvin How much warmer the day is than the standard
 *   one, which leaves the lapse rate as it is
 * @returns The frequency, rad/s
 * @example
 * ```tsx
 * import { buoyancyFrequency } from "@aeronautic/core";
 *
 * const result = buoyancyFrequency(11_000);
 *
 * console.log(result);
 * ```
 */
export const buoyancyFrequency = (
  altitudeMeters: number,
  temperatureOffsetKelvin = 0,
): number => {
  // Over a few metres either side, unless that would cross the ground
  const below = Math.max(altitudeMeters - 5, 0);
  const above = below + 10;

  const lapseKelvinPerMeter =
    (standardAtmosphere(above).temperatureKelvin -
      standardAtmosphere(below).temperatureKelvin) /
    (above - below);

  const temperatureKelvin =
    standardAtmosphere(altitudeMeters).temperatureKelvin +
    temperatureOffsetKelvin;

  // N² = g/T (dT/dz + g/cp): zero for a dry adiabatic lapse, stable above it
  const n2 =
    (STANDARD_GRAVITY / temperatureKelvin) *
    (lapseKelvinPerMeter + STANDARD_GRAVITY / AIR_CP);

  return Math.sqrt(Math.max(n2, 0));
};

/**
 * What of an aircraft its wake is made by.
 */
export type WakeAircraft = {
  massKilograms: number;

  /** Lift over weight */
  loadFactor: number;

  /** Tip to tip */
  spanMeters: number;

  /** True airspeed */
  airspeedMetersPerSecond: number;
};

/**
 * The air a wake sinks through.
 */
export type WakeAir = {
  densityKilogramsPerCubicMeter: number;

  /** Its Brunt–Väisälä frequency, from `buoyancyFrequency` */
  buoyancyRadiansPerSecond: number;

  /** Its eddy dissipation rate. Cruise air's by default */
  dissipationSquareMetersPerCubicSecond?: number;
};

/**
 * The wake an aircraft leaves.
 * @param aircraft Its mass, its span and how it flies
 * @param air The air it flies through
 * @returns The wake
 * @example
 * ```tsx
 * import { wake } from "@aeronautic/core";
 *
 * const result = wake(
 *   {
 *     massKilograms: 200_000,
 *     loadFactor: 1,
 *     spanMeters: 60,
 *     airspeedMetersPerSecond: 240,
 *   },
 *   { densityKilogramsPerCubicMeter: 0.36, buoyancyRadiansPerSecond: 0.01 },
 * );
 *
 * console.log(result);
 * ```
 */
export const wake = (aircraft: WakeAircraft, air: WakeAir): Wake => {
  const { massKilograms, loadFactor, spanMeters, airspeedMetersPerSecond } =
    aircraft;
  const {
    densityKilogramsPerCubicMeter,
    buoyancyRadiansPerSecond,
    dissipationSquareMetersPerCubicSecond = CRUISE_EDDY_DISSIPATION_SQUARE_METERS_PER_CUBIC_SECOND,
  } = air;
  const spacingMeters = (Math.PI / 4) * Math.max(spanMeters, 1e-3);
  const liftNewtons =
    Math.abs(loadFactor) * Math.max(massKilograms, 0) * STANDARD_GRAVITY;

  // Kutta–Joukowski over the vortices' spacing: L = ρ V Γ b₀
  const circulation =
    liftNewtons /
    (Math.max(densityKilogramsPerCubicMeter, 1e-4) *
      Math.max(airspeedMetersPerSecond, 1) *
      spacingMeters);
  const descent = circulation / (2 * Math.PI * spacingMeters);

  // Its own time, and the turbulence against it
  const ownTimeSeconds = spacingMeters / Math.max(descent, 1e-6);
  const epsilonStar =
    Math.cbrt(
      Math.max(dissipationSquareMetersPerCubicSecond, 0) * spacingMeters,
    ) / Math.max(descent, 1e-6);

  return {
    spacingMeters,
    circulationSquareMetersPerSecond: circulation,
    descentMetersPerSecond: loadFactor < 0 ? -descent : descent,
    buoyancyRadiansPerSecond,
    lifetimeSeconds: linkTime(epsilonStar) * ownTimeSeconds,
  };
};

/**
 * How far the wake has sunk at an age.
 *
 * At its own speed at first, slowed by the buoyancy it gains: in air of
 * buoyancy frequency N, it reaches w/N after a quarter period and stops.
 * Once it has linked and broken up, it sinks no further.
 * @param wake The wake
 * @param ageSeconds Seconds since it was shed
 * @returns How far below the flight path, metres: negative, above it
 * @example
 * ```tsx
 * import { type Wake, wakeDescent } from "@aeronautic/core";
 *
 * declare const pair: Wake;
 *
 * const result = wakeDescent(pair, 60);
 *
 * console.log(result);
 * ```
 */
export const wakeDescent = (wake: Wake, ageSeconds: number): number => {
  const buoyancy = wake.buoyancyRadiansPerSecond;
  const age = Math.min(Math.max(ageSeconds, 0), wake.lifetimeSeconds);

  if (buoyancy < 1e-6) {
    return wake.descentMetersPerSecond * age;
  }

  return (
    (wake.descentMetersPerSecond / buoyancy) *
    Math.sin(Math.min(buoyancy * age, Math.PI / 2))
  );
};
