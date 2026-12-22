// Without React: the trails themselves, and the defaults. The component is
// in `@aeronautic/contrails/react`, the physics behind it in
// `@aeronautic/contrails/physics`

export { Contrails } from "./Contrails";
export type {
  ContrailsFrame,
  ContrailsOptions,
  ContrailsState,
} from "./contrailsOptions";
export {
  CONTRAIL_FUEL,
  CONTRAIL_QUALITY,
  defaultContrailAir,
  defaultContrailAirframe,
  defaultContrailFlight,
  defaultContrailLook,
  resolveContrailQuality,
  type ContrailAir,
  type ContrailAirframe,
  type ContrailColor,
  type ContrailEngine,
  type ContrailFlight,
  type ContrailFuel,
  type ContrailFuelName,
  type ContrailLook,
  type ContrailQuality,
  type ContrailQualityName,
} from "./types";
