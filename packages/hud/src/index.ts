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
export { hudBank, type HudBankOptions } from "./symbols/bank";
export { hudBoresight, type HudBoresightOptions } from "./symbols/boresight";
export { defaultHudSymbols } from "./symbols/defaultSymbols";
export {
  hudFlightPathMarker,
  type HudFlightPathMarkerOptions,
} from "./symbols/flightPathMarker";
export { hudHeading, type HudHeadingOptions } from "./symbols/heading";
export {
  hudPitchLadder,
  type HudPitchLadderOptions,
} from "./symbols/pitchLadder";
export { hudReadout, type HudReadoutOptions } from "./symbols/readout";
export type {
  HudPlacement,
  HudReadoutName,
  HudStyle,
  HudSymbol,
  HudSymbolName,
  MountedSymbol,
} from "./symbols/symbolTypes";
export { hudTape, type HudTapeLook, type HudTapeOptions } from "./symbols/tape";
export { hudText, type HudTextOptions } from "./symbols/text";
