// The physics behind the lights, for tools, tests and anyone curious: the
// rule's photometry, the colours, the flash as the eye sees it, the haze,
// the eye's glare and the lamps' beams

export {
  NAV_AFT_CANDELAS,
  NAV_ARC_DEGREES,
  NAV_AREA_A_DEGREES,
  NAV_FORWARD_CANDELAS,
  NAV_OVERLAP_CANDELAS,
  NAV_VERTICAL,
  navigationArea,
  navigationIntensity,
  navigationVertical,
  piecewise,
  wrapDegrees,
  type NavigationSide,
  type NavigationStrength,
} from "./navigation";
export {
  chromaticityRgb,
  ILLUMINANT_A_KELVIN,
  isAviationGreen,
  isAviationRed,
  isAviationWhite,
  LED_GREEN,
  LED_RED,
  planckian,
  type Chromaticity,
} from "./color";
export {
  ANTICOLLISION_CANDELAS,
  ANTICOLLISION_RATE,
  ANTICOLLISION_VERTICAL,
  BLONDEL_REY_SECONDS,
  blondelReyWindow,
  effectiveRatio,
  flashFilmed,
  flashSeen,
  peakIntensity,
  perceivedDuration,
  pulseAt,
  pulseEnergy,
  type Pulse,
  type PulseShape,
} from "./flash";
export {
  AEROSOL_ALBEDO,
  AEROSOL_ASYMMETRY,
  ANGSTROM_EXPONENT,
  densityRatio,
  extinction,
  KOSCHMIEDER,
  RAYLEIGH_SEA_LEVEL,
  transmission,
  WAVELENGTHS_NANOMETERS,
  type Extinction,
} from "@aeronautic/core";
export {
  GLARE_MAX_DEGREES,
  GLARE_MIN_DEGREES,
  glareCore,
  glarePsf,
  glareRadius,
  glareScattered,
  type Observer,
} from "@aeronautic/core";
export {
  beamHalfAngles,
  beamIntensity,
  beamRange,
  henyeyGreenstein,
  rayleighPhase,
} from "./beam";
export { exposureEv100 } from "@aeronautic/core";
