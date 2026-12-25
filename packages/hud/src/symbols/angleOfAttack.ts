import { degreesToRadians, takeSettings } from "@aeronautic/core";
import type { HudPen } from "../HudPen";
import type { HudSituation } from "../HudSituation";
import { type HudStyle, type HudSymbol, styledSymbol } from "./symbolTypes";

/**
 * How an angle of attack bracket is drawn.
 */
export type HudAngleOfAttackOptions = HudStyle & {
  /**
   * The angles of attack to approach at, least and most. 11° to 15° by
   * default, an F-16's: 13° in its middle
   */
  rangeRadians?: readonly [number, number];

  /** Whether it shows only with the landing gear down. It does by default */
  onGear?: boolean;

  /** Which side of the flight path marker it is on. `left` by default */
  side?: "left" | "right";

  /** How far from the marker's middle. 24 mrad by default */
  besideRadians?: number;

  /** How long its three lips are. 6 mrad by default */
  lipRadians?: number;
};

const DEFAULTS: Required<Omit<HudAngleOfAttackOptions, keyof HudStyle>> = {
  rangeRadians: [degreesToRadians(11), degreesToRadians(15)],
  onGear: true,
  side: "left",
  besideRadians: 0.024,
  lipRadians: 0.006,
};
const GEAR_DOWN = 0.5;

/**
 * The approach's bracket, beside the flight path marker: with the marker level
 * with its middle the aircraft is on speed, above it too fast, below it too
 * slow.
 * @param options The angles it spans, when it shows, and its style
 * @returns The symbol
 * @example
 * ```tsx
 * import { degreesToRadians } from "@aeronautic/core";
 * import { Hud, hudAngleOfAttack } from "@aeronautic/hud";
 *
 * const rangeRadians = [degreesToRadians(7), degreesToRadians(9)] as const;
 * const hud = new Hud({ symbols: [hudAngleOfAttack({ rangeRadians })] });
 * ```
 */
export const hudAngleOfAttack = (
  options: HudAngleOfAttackOptions = {},
): HudSymbol => {
  const settings = takeSettings(DEFAULTS, options);
  const { rangeRadians, onGear, besideRadians, lipRadians } = settings;
  const [least, most] = rangeRadians;
  const side = settings.side === "left" ? -1 : 1;

  // The marker is as far under the boresight as the angle of attack, so the
  // bracket stands still
  const middle = -Math.tan((least + most) / 2);
  const high = -Math.tan(least) - middle;
  const low = -Math.tan(most) - middle;

  /** @hot */
  const draw = (pen: HudPen, situation: HudSituation) => {
    if (onGear && situation.flight.gear < GEAR_DOWN) return;

    // Its height is the angles', whatever its scale
    const top = high / pen.scale;
    const bottom = low / pen.scale;
    const x = side * besideRadians;
    const lip = x - side * lipRadians;

    pen.place(situation.flightPathX, middle);
    pen.line(x, top, x, bottom);
    pen.line(x, top, lip, top);
    pen.line(x, bottom, lip, bottom);
    pen.line(x, 0, lip, 0);
  };

  return styledSymbol("angleOfAttack", options, draw);
};
