import type { AfterburnerNozzle } from "../AfterburnerNozzle";
import { jetState } from "../jetState";
import type { AfterburnerProfile } from "../types";
import { airTemperature, writeGlow } from "./plumeGlow";

// How far each may move before a plume's light is added up again: about a
// hundredth of it
const THROTTLE_STEP = 0.001;
const ALTITUDE_STEP_METERS = 50;
const AIRSPEED_STEP = 5;
const TEMPERATURE_STEP_KELVIN = 1;

/** Whether the throttle has moved enough, or come to rest. @hot */
const hasThrottled = (nozzle: AfterburnerNozzle): boolean => {
  const moved = Math.abs(nozzle._drawn - nozzle._light.throttle);

  // NaN the first time, and never less than anything
  return (
    !(moved < THROTTLE_STEP) ||
    (moved > 0 && nozzle._drawn === nozzle._throttle)
  );
};

/** Whether the air has changed enough. @hot */
const isElsewhere = (
  { _light: light }: AfterburnerNozzle,
  profile: AfterburnerProfile,
): boolean =>
  !(
    Math.abs(profile.altitudeMeters - light.altitudeMeters) <
      ALTITUDE_STEP_METERS &&
    Math.abs(profile.airspeedMetersPerSecond - light.airspeedMetersPerSecond) <
      AIRSPEED_STEP &&
    Math.abs(profile.temperatureOffsetKelvin - light.temperatureOffsetKelvin) <
      TEMPERATURE_STEP_KELVIN
  );

/** Whether a nozzle's light is out of date. @hot */
const isStale = (
  nozzle: AfterburnerNozzle,
  profile: AfterburnerProfile,
): boolean => {
  const { _light: light } = nozzle;

  // A new object each when they are set, and written in place by the flight
  return (
    light.params !== nozzle._params ||
    light.profile !== profile ||
    light.scale !== nozzle._scale ||
    hasThrottled(nozzle) ||
    isElsewhere(nozzle, profile)
  );
};

/** Add a nozzle's light up, and keep what it was for. */
const refresh = (nozzle: AfterburnerNozzle, profile: AfterburnerProfile) => {
  const { _light: light, _params: params, _drawn, _scale } = nozzle;
  const jet = jetState(params, _drawn, profile, _scale);
  const { glow } = light;

  light.params = params;
  light.profile = profile;
  light.throttle = _drawn;
  light.scale = _scale;
  light.altitudeMeters = profile.altitudeMeters;
  light.airspeedMetersPerSecond = profile.airspeedMetersPerSecond;
  light.temperatureOffsetKelvin = profile.temperatureOffsetKelvin;

  writeGlow(
    { params, jet, profile, ambientKelvin: airTemperature(profile) },
    glow,
  );
  light.luminance =
    0.2126 * glow.red + 0.7152 * glow.green + 0.0722 * glow.blue;
};

/**
 * Work a nozzle's light out again if it is out of date.
 * @param nozzle The nozzle
 * @param profile The air it is in
 * @returns Whether it was
 * @hot
 * @internal
 */
export const refreshGlow = (
  nozzle: AfterburnerNozzle,
  profile: AfterburnerProfile,
): boolean => {
  if (!isStale(nozzle, profile)) return false;

  refresh(nozzle, profile);

  return true;
};
