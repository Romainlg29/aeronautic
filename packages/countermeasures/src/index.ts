// Without React: the countermeasures themselves, and the defaults. The
// component is in `@aeronautic/countermeasures/react`, the physics behind it
// in `@aeronautic/countermeasures/physics`

export { Countermeasures } from "./Countermeasures";
export {
  defaultCountermeasuresSettings,
  type CountermeasuresFrame,
  type CountermeasuresOptions,
  type CountermeasuresSettings,
  type CountermeasuresState,
} from "./countermeasuresOptions";
export {
  COUNTERMEASURES_QUALITY,
  resolveCountermeasuresQuality,
  type BurningFlare,
  type CountermeasuresAir,
  type CountermeasuresAirframe,
  type CountermeasuresFlight,
  type CountermeasuresLook,
  type CountermeasuresQuality,
  type CountermeasuresQualityName,
  type Dispenser,
  type DispenserMount,
} from "./types";
export { CHAFF, type Chaff, type ChaffName } from "./chaff";
export { FLARE, type Flare, type FlareName } from "./flare";
export type { Payload, Program } from "./program";
