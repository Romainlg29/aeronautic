// Without React: the vapour itself, the airframe's capture, and the defaults.
// The component is in `@aeronautic/wing-vapor/react`, the aerodynamics and the
// condensation behind it in `@aeronautic/wing-vapor/physics`

export {
  WingVapor,
  type WingVaporFrame,
  type WingVaporOptions,
} from "./WingVapor";
export {
  captureAirframe,
  captureAirframeAsync,
  measureAirframe,
  type MeasuredAirframe,
} from "./measure";
export {
  deserializeCapture,
  serializeCapture,
  type BakedAirframe,
} from "./measure/bake";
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
