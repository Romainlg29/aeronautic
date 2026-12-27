import { hudAirspeed } from "./airspeed";
import { hudAltitude } from "./altitude";
import { hudAngleOfAttack } from "./angleOfAttack";
import { hudBank } from "./bank";
import { hudBoresight } from "./boresight";
import { hudFlightPathMarker } from "./flightPathMarker";
import { hudHeading } from "./heading";
import { hudPitchLadder } from "./pitchLadder";
import { hudReadout } from "./readout";
import type { HudSymbol } from "./symbolTypes";

/**
 * What a HUD shows when it is not told: a fighter's, for flying rather than
 * aiming. Another symbol of the same name takes the place of one of these.
 * @returns New symbols
 * @example
 * ```tsx
 * import { defaultHudSymbols, Hud, hudBank } from "@aeronautic/hud";
 *
 * // The defaults, but for the bank along the top
 * const bank = hudBank({ side: "top" });
 * const hud = new Hud({ symbols: [...defaultHudSymbols(), bank] });
 * ```
 */
export const defaultHudSymbols = (): HudSymbol[] =>
  [
    hudBoresight(),
    hudPitchLadder(),
    hudFlightPathMarker(),
    hudAirspeed(),
    hudAltitude(),
    hudHeading(),
    hudBank(),
    hudAngleOfAttack(),
    hudReadout({ name: "loadFactor" }),
    hudReadout({ name: "mach" }),
    hudReadout({ name: "peakLoadFactor" }),
    hudReadout({ name: "angleOfAttackReadout" }),
  ].map((symbol) => Object.assign(symbol, { isDefault: true }));
