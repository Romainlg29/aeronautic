import { moistAir } from "@aeronautic/core";

// What the landing's flight is flown in and how fast it may go. Kept apart
// from the scene, so the page can read it without loading three

/** Where it flies: low over the sea, or at the tropopause. */
export type Level = "low" | "high";

export type Sky = "day" | "night";

/** A humid summer day, just over the sea. */
export const AIR = {
  altitudeMeters: 100,
  temperatureOffsetKelvin: 10,
  relativeHumidity: 0.88,
};

const moist = moistAir(
  AIR.altitudeMeters,
  AIR.relativeHumidity,
  AIR.temperatureOffsetKelvin,
);

/**
 * This low a fighter is held back by its airframe, not its thrust: the F-15
 * and the F-16 are placarded at 800 knots calibrated. That is equivalent
 * airspeed here, so the true speed is it over the root of the density ratio.
 */
const LIMIT_METERS_PER_SECOND = 800 * 0.514444;
const SEA_LEVEL_DENSITY_KILOGRAMS_PER_CUBIC_METER = 1.225;

// The Mach number it settles at, clean: at idle, at military power, in reheat
const IDLE_MACH = 0.3;
const DRY_MACH = 0.9;
const REHEAT_MACH =
  (LIMIT_METERS_PER_SECOND *
    Math.sqrt(
      SEA_LEVEL_DENSITY_KILOGRAMS_PER_CUBIC_METER /
        moist.densityKilogramsPerCubicMeter,
    )) /
  moist.soundMetersPerSecond;

/**
 * The Mach number a throttle settles at, clean. The drag climbs steeply round
 * Mach one, so the first of the reheat buys the least speed.
 * @param throttle The throttle, 0 to 1.1
 */
export const cruiseMach = (throttle: number) =>
  throttle <= 1
    ? IDLE_MACH + (DRY_MACH - IDLE_MACH) * throttle
    : DRY_MACH + (REHEAT_MACH - DRY_MACH) * ((throttle - 1) / 0.1) ** 2;

/** Just over Mach one, the vapor cone on it. */
const START_MACH = 1.04;

/** The throttle that holds it there: `cruiseMach` turned round. */
export const START_THROTTLE =
  1 + 0.1 * Math.sqrt((START_MACH - DRY_MACH) / (REHEAT_MACH - DRY_MACH));
