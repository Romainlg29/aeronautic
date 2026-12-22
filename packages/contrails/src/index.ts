// Without React: the trails themselves, and the defaults. The component is
// in `@aeronautic/contrails/react`, the physics behind it in
// `@aeronautic/contrails/physics`

export { Contrails } from "./Contrails";
export {
  defaultContrailsSettings,
  type ContrailsFrame,
  type ContrailsOptions,
  type ContrailsSettings,
  type ContrailsState,
} from "./contrailsOptions";
export {
  CONTRAIL_FUEL,
  CONTRAIL_QUALITY,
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
