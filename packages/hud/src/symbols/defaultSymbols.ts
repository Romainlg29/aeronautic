import { radiansToDegrees } from "@aeronautic/core";
import { hudAirspeed } from "./airspeed";
import { hudAltitude } from "./altitude";
import { hudAngleOfAttack } from "./angleOfAttack";
import { hudBank } from "./bank";
import { hudBoresight } from "./boresight";
import { hudFlightPathMarker } from "./flightPathMarker";
import { hudHeading } from "./heading";
import { hudPitchLadder } from "./pitchLadder";
import { hudReadout, type HudReadoutOptions } from "./readout";
import type { HudSymbol } from "./symbolTypes";

/**
 * The numbers round the scales: the load factor and the most it has been, the
 * Mach number and the angle of attack.
 * @internal
 */
export const DEFAULT_READOUTS: readonly HudReadoutOptions[] = [
  {
    label: "G",
    decimals: 1,
    position: [-0.18, 0.095],
    value: ({ flight }) => flight.loadFactor,
  },
  {
    label: "M",
    decimals: 2,
    position: [-0.18, -0.095],
    value: ({ flight }) => flight.mach,
  },
  {
    label: "G",
    decimals: 1,
    position: [-0.18, -0.112],
    value: ({ peakLoadFactor }) => peakLoadFactor,
  },
  {
    label: "A",
    decimals: 1,
    position: [0.125, -0.095],
    value: ({ flight }) => radiansToDegrees(flight.angleOfAttackRadians),
  },
];

/**
 * What a HUD shows when it is not told: a fighter's, for flying rather than
 * aiming.
 * @returns New symbols
 * @example
 * ```tsx
 * import { defaultHudSymbols, Hud, hudReadout } from "@aeronautic/hud";
 *
 * const throttle = hudReadout({ value: ({ flight }) => flight.throttle });
 * const hud = new Hud({ symbols: [...defaultHudSymbols(), throttle] });
 * ```
 */
export const defaultHudSymbols = (): HudSymbol[] => [
  hudBoresight(),
  hudPitchLadder(),
  hudFlightPathMarker(),
  hudAirspeed(),
  hudAltitude(),
  hudHeading(),
  hudBank(),
  hudAngleOfAttack(),
  ...DEFAULT_READOUTS.map((readout) => hudReadout(readout)),
];
