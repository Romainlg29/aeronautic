// The physics behind the look, for tools, tests and anyone curious: the air,
// the jet's shape, blackbody colour and the plume's level of detail

export { anchorAdrift, MAX_ANCHOR_DISTANCE_METERS } from "./plumeAnchor";
export {
  BLACKBODY_MAX_KELVIN,
  BLACKBODY_MIN_KELVIN,
  blackbodyLuminance,
  blackbodyRgb,
  getBlackbodyLut,
  REFERENCE_TEMPERATURE_KELVIN,
} from "./blackbody";
export {
  buildNoiseVolume,
  getNoiseVolume,
  NOISE_VOLUME_PERIOD,
  NOISE_VOLUME_TEXELS,
} from "./noiseVolume";
export { atmosphere, type AirState } from "./atmosphere";
export { buildPlumeHull } from "./plumeHull";
export {
  clampNozzleSquareness,
  nozzleOutlineFit,
  NOZZLE_SQUARENESS_MAX,
  NOZZLE_SQUARENESS_MIN,
  type NozzleOutlineFit,
} from "./nozzleOutline";
export {
  equivalenceRatio,
  propellantEffects,
  propellantParams,
} from "./propellant";
export {
  burnerLit,
  dryTemperature,
  jetCentreline,
  jetHalfWidth,
  plumeAdaptation,
  plumeExtent,
  PLUME_IDLE_GLOW,
  PLUME_LIGHT_OFF,
  PLUME_MIN_REHEAT,
  PLUME_SOOT_FLAME_KELVIN,
} from "./plumeProfile";
export { jetState } from "./jetState";
export { type JetState } from "./jet/jetTypes";
export {
  plumeLod,
  type PlumeLodLimits,
  plumeScreenSpan,
  PLUME_LOD_CULLED,
  PLUME_LOD_FAR,
  PLUME_LOD_MID,
  PLUME_LOD_NEAR,
} from "./plumeLevels";
export { plumeGlow, type PlumeGlow } from "./light/plumeGlow";
