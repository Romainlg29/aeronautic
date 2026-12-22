// The plume's TSL, for building a material of your own or changing this one
// See docs/design/afterburner.md

export { hashCell, valueNoise } from "@aeronautic/core";
export {
  signed,
  turbulence,
  volumeNoise,
  volumeTurbulence,
  volumeWander,
  wanderNoise,
} from "./noise";
export { blackbody } from "./blackbody";
export {
  PLUME_EPSILON,
  type PlumeContext,
  type PlumeEngineNodes,
  type PlumeFieldHooks,
  type PlumeFieldOptions,
  type PlumeFieldSample,
  type PlumeFrame,
  type PlumeAirNodes,
  type PlumeJetNodes,
  type PlumeOutlineNodes,
  type PlumeOutlineRadius,
  type PlumeProfileNodes,
  type PlumeSampleContext,
  type PlumeSunNodes,
} from "./plumeTypes";
export {
  plumeBound,
  plumeBoundCoarse,
  plumeCentreline,
  plumeClosest,
  plumeFrame,
  plumeHalfWidth,
  plumeOutline,
  plumeSpan,
  plumeStation,
} from "./plumeShape";
export { plumeField } from "./plume";
export { plumeJet } from "./plumeJet";
export { plumeSunDepth, plumeSunPhase } from "./plumeSun";
export { AFTERBURNER_ATTRIBUTES } from "../afterburnerAttributes";
export { createAfterburnerMaterial } from "../afterburnerMaterial";
export {
  createAfterburnerUniforms,
  writeAfterburnerProfile,
  type AfterburnerUniforms,
} from "../afterburnerUniforms";
export {
  type AfterburnerHooks,
  type AfterburnerMaterial,
  type AfterburnerMaterialOptions,
  type AfterburnerOutline,
  type AfterburnerPixel,
} from "../afterburnerHooks";
