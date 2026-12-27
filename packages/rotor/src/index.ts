// Without React: the rotor itself, and the defaults. The component is in
// `@aeronautic/rotor/react`, the physics behind it in
// `@aeronautic/rotor/physics`

export { Rotor } from "./Rotor";
export {
  defaultRotorSettings,
  type RotorFrame,
  type RotorOptions,
  type RotorSettings,
  type RotorState,
} from "./rotorOptions";
export {
  resolveSurface,
  ROTOR_SURFACE,
  type RotorSurface,
  type SurfaceName,
} from "./surfaces";
export {
  resolveRotorQuality,
  ROTOR_QUALITY,
  type RotorAir,
  type RotorEffects,
  type RotorFlight,
  type RotorGeometry,
  type RotorGround,
  type RotorLook,
  type RotorQuality,
  type RotorQualityName,
} from "./types";
