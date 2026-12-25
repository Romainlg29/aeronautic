import type { FC } from "react";
import { DEFAULT_READOUTS } from "../symbols/defaultSymbols";
import {
  HudAirspeed,
  HudAltitude,
  HudAngleOfAttack,
  HudBank,
  HudBoresight,
  HudFlightPathMarker,
  HudHeading,
  HudPitchLadder,
  HudReadout,
} from "./HudParts";

/**
 * What a `<Hud>` shows when it is given no children: a fighter's symbols, for
 * flying rather than aiming. Put your own beside it.
 * @returns The symbols
 * @example
 * ```tsx
 * import { Hud, HudDefaults, HudReadout } from "@aeronautic/hud/react";
 *
 * export const WithDescent = () => (
 *   <Hud>
 *     <HudDefaults />
 *     <HudReadout value={({ climbRadians }) => climbRadians * 57.3} />
 *   </Hud>
 * );
 * ```
 */
export const HudDefaults: FC = () => (
  <>
    <HudBoresight />
    <HudPitchLadder />
    <HudFlightPathMarker />
    <HudAirspeed />
    <HudAltitude />
    <HudHeading />
    <HudBank />
    <HudAngleOfAttack />
    {DEFAULT_READOUTS.map((readout) => (
      <HudReadout key={readout.position?.join()} {...readout} />
    ))}
  </>
);
