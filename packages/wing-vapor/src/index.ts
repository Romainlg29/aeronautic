// Without React: the vapour itself, the airframe's capture, and the defaults.
// The component is in `@aeronautic/wing-vapor/react`, the aerodynamics and the
// condensation behind it in `@aeronautic/wing-vapor/physics`

export { WingVapor } from "./WingVapor";
export {
  defaultWingVaporSettings,
  type WingVaporFrame,
  type WingVaporOptions,
  type WingVaporSettings,
} from "./wingVaporOptions";
export type { LiftTable } from "./liftTable";
export type { LiftSpread, LiftStrips, SolvedLift } from "./solved/liftSpread";
export { SeaSpray } from "./spray/SeaSpray";
export type { SeaSurface } from "./spray/lifted";
export {
  defaultSeaSpraySettings,
  resolveSeaSprayQuality,
  SEA_SPRAY_QUALITY,
  type SeaSprayOptions,
  type SeaSprayQuality,
  type SeaSprayQualityName,
  type SeaSpraySettings,
  type SeaSprayState,
} from "./spray/seaSprayOptions";
export { measureAirframe, type MeasuredAirframe } from "@aeronautic/core";
export { captureAirframe, captureAirframeAsync } from "./measure";
export {
  deserializeCapture,
  serializeCapture,
  type BakedAirframe,
} from "./bake";
export {
  defaultVaporAir,
  defaultVaporAirframe,
  defaultVaporEffects,
  defaultVaporFlight,
  defaultVaporLook,
  resolveVaporQuality,
  VAPOR_QUALITY,
  type VaporAir,
  type VaporAirframe,
  type VaporColor,
  type VaporEffects,
  type VaporFlight,
  type VaporLook,
  type VaporQuality,
  type VaporQualityName,
} from "./types";
