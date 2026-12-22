import {
  ramPressure,
  SEA_LEVEL_KELVIN,
  speedOfSound,
  standardAtmosphere,
} from "@aeronautic/core";
import type { AfterburnerProfile } from "./types";

// The air the engines run in, from the International Standard Atmosphere
// See docs/design/afterburner.md

/**
 * The air at one profile's altitude.
 */
export type AirState = {
  /** In kelvin, the day's offset included */
  temperatureKelvin: number;

  /** Pressure and density as shares of sea level's on a standard day */
  pressure: number;
  density: number;

  /** How fast sound runs in it */
  soundMetersPerSecond: number;

  /** The stagnation over static pressure an inlet moving through it recovers */
  ram: number;
};

/**
 * The air one profile puts the engines in.
 *
 * The pressure is the standard one at the altitude, and the day's offset warms
 * the air at that pressure, so a hot day is a thinner one.
 * @param profile The altitude, the day and the airspeed
 * @returns The air
 * @example
 * ```tsx
 * import { atmosphere } from "@aeronautic/afterburner/physics";
 * import type { AfterburnerProfile } from "@aeronautic/afterburner";
 *
 * declare const profile: AfterburnerProfile;
 *
 * const { temperatureKelvin, soundMetersPerSecond } = atmosphere(profile);
 *
 * console.log(temperatureKelvin, soundMetersPerSecond);
 * ```
 */
export const atmosphere = (profile: AfterburnerProfile): AirState => {
  const standard = standardAtmosphere(profile.altitudeMeters);

  const temperatureKelvin = Math.max(
    standard.temperatureKelvin + profile.temperatureOffsetKelvin,
    1,
  );

  const soundMetersPerSecond = speedOfSound(temperatureKelvin);

  return {
    temperatureKelvin,
    pressure: standard.pressure,
    density: (standard.pressure * SEA_LEVEL_KELVIN) / temperatureKelvin,
    soundMetersPerSecond,
    ram: ramPressure(
      Math.max(profile.airspeedMetersPerSecond, 0) / soundMetersPerSecond,
    ),
  };
};
