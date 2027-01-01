// The physics behind the countermeasures, for tools and tests: the grain, the
// flame, the flight, the smoke, the chaff and the dispensers' programs

export {
  airstreamShare,
  bandIntensity,
  burnTime,
  dragPerSpeed2,
  flameRadiance,
  FLARE,
  flareAtPressure,
  flareLight,
  grainAt,
  grainLength,
  luminousPerBand,
  massRate,
  meanArea,
  mixtureDensity,
  MTV_DENSITIES,
  MTV_FRACTIONS,
  SEA_LEVEL_DENSITY,
  terminalSpeed,
  trailColors,
  type Flare,
  type FlareLight,
  type FlareName,
  type Grain,
} from "./flare";
export {
  airViscosity,
  CHAFF,
  chaffBloom,
  chaffCrossSection,
  chaffFallSpeed,
  chaffMass,
  dipoleCount,
  dipoleTilt,
  dipoleTumbleRate,
  glintShare,
  levelShadow,
  mirrorDensity,
  SUN_RADIUS_RADIANS,
  type Chaff,
  type ChaffAir,
  type ChaffName,
} from "./chaff";
export {
  bandRadiance,
  blackbodyLuminance,
  KM,
  PHOTOPIC,
  planck,
} from "./graybody";
export { smokeSigma } from "./smoke";
export { henyeyGreenstein, SEA_LEVEL_PASCALS } from "@aeronautic/core";
export {
  defaultProgram,
  programReleases,
  type Payload,
  type Program,
  type Release,
} from "./program";
export { flameStrength } from "./flame";
