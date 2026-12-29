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
export type { DragTable } from "./dragTable";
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
export { MissileSmoke } from "./missile/MissileSmoke";
export type { MotorTrail } from "./missile/MotorTrail";
export {
  defaultMissileSmokeSettings,
  MISSILE_SMOKE_QUALITY,
  type MissileSmokeOptions,
  type MissileSmokeQuality,
  type MissileSmokeQualityName,
  type MissileSmokeSettings,
  type MissileSmokeState,
} from "./missile/missileSmokeOptions";
export {
  defaultMissileMotorSettings,
  MISSILE_PROPELLANT,
  type MissileMotorSettings,
  type MissilePropellant,
  type MissilePropellantName,
} from "./missile/propellants";
