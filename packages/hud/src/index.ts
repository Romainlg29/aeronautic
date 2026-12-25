// Without React: the HUD and its symbols. The components are in
// `@aeronautic/hud/react`, the airspeed's formulas in `@aeronautic/hud/physics`

export { Hud } from "./Hud";
export {
  defaultHudSettings,
  type HudLook,
  type HudOptics,
  type HudOptions,
  type HudOrientation,
  type HudReading,
  type HudSettings,
  type HudState,
  type HudUnits,
} from "./hudOptions";
export { HudPen, type HudNumberFormat, type HudTextAlign } from "./HudPen";
export { HudSituation } from "./HudSituation";
export { hudAirspeed } from "./symbols/airspeed";
export { hudAltitude } from "./symbols/altitude";
export {
  hudAngleOfAttack,
  type HudAngleOfAttackOptions,
} from "./symbols/angleOfAttack";
export { hudBank } from "./symbols/bank";
export { hudBoresight } from "./symbols/boresight";
export { defaultHudSymbols } from "./symbols/defaultSymbols";
export { hudFlightPathMarker } from "./symbols/flightPathMarker";
export { hudHeading } from "./symbols/heading";
export {
  hudPitchLadder,
  type HudPitchLadderOptions,
} from "./symbols/pitchLadder";
export { hudReadout, type HudReadoutOptions } from "./symbols/readout";
export type {
  HudPlacement,
  HudSymbol,
  MountedSymbol,
} from "./symbols/symbolTypes";
