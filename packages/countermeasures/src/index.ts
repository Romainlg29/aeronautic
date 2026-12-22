// Without React: the countermeasures themselves, and the defaults. The
// component is in `@aeronautic/countermeasures/react`, the physics behind it
// in `@aeronautic/countermeasures/physics`

export { Countermeasures } from "./Countermeasures";
export type {
  CountermeasuresFrame,
  CountermeasuresOptions,
} from "./countermeasuresOptions";
export {
  COUNTERMEASURES_QUALITY,
  defaultCountermeasuresAir,
  defaultCountermeasuresAirframe,
  defaultCountermeasuresFlight,
  defaultCountermeasuresLook,
  resolveCountermeasuresQuality,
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
export { defaultProgram, type Payload, type Program } from "./program";
