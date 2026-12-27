import type { FC } from "react";
import { hudReadout, type HudReadoutOptions } from "../symbols/readout";
import type { HudSymbol as CoreSymbol } from "../symbols/symbolTypes";
import { hudTape, type HudTapeOptions } from "../symbols/tape";
import { hudText, type HudTextOptions } from "../symbols/text";
import { useSymbol } from "./useSymbol";

// The symbols that show what an app gives them

const asSymbol = (symbol: CoreSymbol) => symbol;

/**
 * A number of your own.
 * @param props What it reads, its label, where it is, and its style
 * @returns Nothing: its `<Hud>` draws it
 * @example
 * ```tsx
 * import { Hud, HudDefaults, HudReadout } from "@aeronautic/hud/react";
 *
 * export const WithThrottle = () => (
 *   <Hud>
 *     <HudDefaults />
 *     <HudReadout
 *       label="THR"
 *       value={({ flight }) => flight.throttle * 100}
 *       position={[0.125, -0.112]}
 *     />
 *   </Hud>
 * );
 * ```
 */
export const HudReadout: FC<HudReadoutOptions> = (props) => {
  useSymbol("HudReadout", hudReadout, props);

  return null;
};

/**
 * A symbol of your own, written with the pen every frame.
 * @param props What draws it, and its style
 * @returns Nothing: its `<Hud>` draws it
 * @example
 * ```tsx
 * import type { HudPen, HudSituation } from "@aeronautic/hud";
 * import { Hud, HudDefaults, HudSymbol } from "@aeronautic/hud/react";
 * import { Vector2, Vector3 } from "three";
 *
 * const RUNWAY = new Vector3(0, 0, -8000);
 * const at = new Vector2();
 *
 * // A box round the runway, wherever it is seen
 * const drawRunway = (pen: HudPen, situation: HudSituation) => {
 *   if (situation.project(RUNWAY, at)) pen.circle(at.x, at.y, 0.012);
 * };
 *
 * export const Approach = () => (
 *   <Hud>
 *     <HudDefaults />
 *     <HudSymbol draw={drawRunway} />
 *   </Hud>
 * );
 * ```
 */
export const HudSymbol: FC<Omit<CoreSymbol, "isDefault">> = (props) => {
  useSymbol("HudSymbol", asSymbol, props);

  return null;
};

/**
 * A scale of your own, sliding past its box.
 * @param props What it reads, how it is divided, where it is, and its style
 * @returns Nothing: its `<Hud>` draws it
 * @example
 * ```tsx
 * import { Hud, HudDefaults, HudTape } from "@aeronautic/hud/react";
 *
 * export const WithThrottle = () => (
 *   <Hud>
 *     <HudDefaults />
 *     <HudTape
 *       label="THR"
 *       value={({ flight }) => flight.throttle * 100}
 *       position={[0.05, -0.05]}
 *       heightRadians={0.08}
 *       leastValue={0}
 *     />
 *   </Hud>
 * );
 * ```
 */
export const HudTape: FC<HudTapeOptions> = (props) => {
  useSymbol("HudTape", hudTape, props);

  return null;
};

/**
 * A text: a mode's name, a warning.
 * @param props What it says, where it is, when it shows, and its style
 * @returns Nothing: its `<Hud>` draws it
 * @example
 * ```tsx
 * import { Hud, HudDefaults, HudText } from "@aeronautic/hud/react";
 *
 * export const WithWarning = () => (
 *   <Hud>
 *     <HudDefaults />
 *     <HudText
 *       text="GEAR"
 *       position={[0, -0.13]}
 *       boxed
 *       visible={({ flight }) => flight.gear > 0.5}
 *     />
 *   </Hud>
 * );
 * ```
 */
export const HudText: FC<HudTextOptions> = (props) => {
  useSymbol("HudText", hudText, props);

  return null;
};
