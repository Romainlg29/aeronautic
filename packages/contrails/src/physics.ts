// The physics behind the trails, for tools, tests and anyone curious. The
// air itself is `@aeronautic/core`'s

export {
  HOMOGENEOUS_FREEZING_KELVIN,
  ICE_DENSITY,
  humidityOverWater,
  iceHumidity,
  iceSaturationPressure,
  waterSaturationPressure,
} from "./ice";
export {
  ageAtDilution,
  dilution,
  extinctionEfficiency,
  mixingSlope,
  mixture,
  PLUME_MAX_AGE_SECONDS,
  PLUME_MIN_AGE_SECONDS,
  plumeAt,
  plumeFormation,
  schmidtAppleman,
  type ContrailFormation,
  type Emission,
  type PlumeFormation,
  type PlumeState,
} from "./plume";
export { captureTime, exhaustOffset } from "./wake";
export {
  buoyancyFrequency,
  CRUISE_EDDY_DISSIPATION_SQUARE_METERS_PER_CUBIC_SECOND,
  linkTime,
  wake,
  wakeDescent,
  type Wake,
  type WakeAir,
  type WakeAircraft,
} from "@aeronautic/core";
export {
  reheatConsumption,
  THROTTLE_RATIO,
  thrustLapse,
  type EnginePower,
} from "./thrust";
export { createLaidTrails, type LaidTrails } from "./laidTrails";
export {
  TRAIL_POINTS_PER_EFOLD,
  TRAIL_MIN_AGE_SECONDS,
  trailAges,
} from "./trailAges";
export { TrailHistory, type TrailFlight, type TrailPoint } from "./history";
export { missileSmokeSigma, type SmokeSpread } from "./missile/smokeWidth";
