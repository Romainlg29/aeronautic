import type { FlightValues } from "../flightTypes";
import { STANDARD_GRAVITY } from "../gravity";
import { degreesToRadians } from "../units";

// How hard the air shakes an aircraft
// See docs/design/core.md, "The camera's shake"

/**
 * A swept wing's lift slope, a radian: the textbook's middling one.
 * @internal
 */
export const LIFT_SLOPE = 4;

/**
 * The most lift coefficient a wing makes, so a stall when slow is gentle.
 * @internal
 */
export const HIGHEST_LIFT = 1.6;

/** From where the flow starts to break up to where all of it has. */
const BUFFET_RISE_RADIANS = degreesToRadians(7.8);

/** MIL-F-8785C's turbulence scale over 2000 ft; lower down, the height. */
const HIGHEST_SCALE_METERS = 533;
const LOWEST_SCALE_METERS = 3;

type Air = Pick<FlightValues, "airspeedMetersPerSecond" | "altitudeMeters"> &
  Pick<FlightValues, "dynamicPressurePascals">;

/**
 * The normal acceleration gusts give an aircraft.
 * @param air The air, and how fast it is flown through
 * @param gustMetersPerSecond The gusts' root mean square
 * @param slopePerKilogram What a radian lifts over the dynamic pressure, m²,
 * for each kilogram of the aircraft
 * @returns Its root mean square, in m/s²
 * @hot
 * @internal
 */
export const gustAcceleration = (
  air: Readonly<Air>,
  gustMetersPerSecond: number,
  slopePerKilogram: number,
): number =>
  air.airspeedMetersPerSecond > 0
    ? (air.dynamicPressurePascals * slopePerKilogram * gustMetersPerSecond) /
      air.airspeedMetersPerSecond
    : 0;

/**
 * How long a gust lasts for an aircraft crossing it.
 * @param air The air, and how fast it is flown through
 * @returns Seconds, infinite when it stands still
 * @hot
 * @internal
 */
export const gustSeconds = (
  air: Readonly<
    Pick<FlightValues, "airspeedMetersPerSecond" | "altitudeMeters">
  >,
): number =>
  Math.min(
    Math.max(air.altitudeMeters, LOWEST_SCALE_METERS),
    HIGHEST_SCALE_METERS,
  ) / Math.max(air.airspeedMetersPerSecond, 0);

/**
 * Whether a flight is told the gusts that it is in, rather than how rough the
 * air is.
 * @param flight The flight's values
 * @returns Whether either is blowing
 * @hot
 * @internal
 */
export const hasOwnGusts = (
  flight: Readonly<
    Pick<FlightValues, "gustUpMetersPerSecond" | "gustRightMetersPerSecond">
  >,
): boolean =>
  flight.gustUpMetersPerSecond !== 0 || flight.gustRightMetersPerSecond !== 0;

type Pull = Pick<
  FlightValues,
  "angleOfAttackRadians" | "loadFactor" | "dynamicPressurePascals"
>;

type Buffet = {
  buffetOnsetRadians: number;
  buffetRatio: number;
};

/**
 * The normal acceleration a stalling wing's buffet gives an aircraft.
 * @param pull How it is flown
 * @param buffet Where it starts, and how hard it gets
 * @param highestPerKilogram The most the wing lifts over the dynamic pressure,
 * m², for each kilogram of the aircraft
 * @returns Its root mean square, in m/s²
 * @hot
 * @internal
 */
export const buffetAcceleration = (
  pull: Readonly<Pull>,
  buffet: Readonly<Buffet>,
  highestPerKilogram: number,
): number => {
  const past =
    (Math.abs(pull.angleOfAttackRadians) - buffet.buffetOnsetRadians) /
    BUFFET_RISE_RADIANS;

  if (past <= 0) return 0;

  const highestLoad =
    (highestPerKilogram * pull.dynamicPressurePascals) / STANDARD_GRAVITY;

  return (
    Math.min(past, 1) *
    buffet.buffetRatio *
    Math.min(Math.abs(pull.loadFactor), highestLoad) *
    STANDARD_GRAVITY
  );
};
