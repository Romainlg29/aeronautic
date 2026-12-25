import { degreesToRadians } from "@aeronautic/core";
import type { HudPen } from "../HudPen";
import type { HudSituation } from "../HudSituation";
import type { HudSymbol } from "./symbolTypes";

/**
 * How an angle of attack bracket is drawn.
 */
export type HudAngleOfAttackOptions = {
  /**
   * The angles of attack to approach at, least and most. 11° to 15° by
   * default, an F-16's: 13° in its middle
   */
  rangeRadians?: readonly [number, number];

  /** Whether it shows only with the landing gear down. It does by default */
  onGear?: boolean;
};

const BESIDE = 0.024;
const LIP = 0.006;
const GEAR_DOWN = 0.5;

/**
 * The approach's bracket, beside the flight path marker: with the marker level
 * with its middle the aircraft is on speed, above it too fast, below it too
 * slow.
 * @param options The angles it spans, and when it shows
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
export const hudAngleOfAttack = ({
  rangeRadians: [least, most] = [degreesToRadians(11), degreesToRadians(15)],
  onGear = true,
}: HudAngleOfAttackOptions = {}): HudSymbol => {
  // The marker is as far under the boresight as the angle of attack, so the
  // bracket stands still
  const top = -Math.tan(least);
  const bottom = -Math.tan(most);
  const middle = -Math.tan((least + most) / 2);

  /** @hot */
  const draw = (pen: HudPen, situation: HudSituation) => {
    if (onGear && situation.flight.gear < GEAR_DOWN) return;

    const x = situation.flightPathX - BESIDE;

    pen.line(x, top, x, bottom);
    pen.line(x, top, x + LIP, top);
    pen.line(x, bottom, x + LIP, bottom);
    pen.line(x, middle, x + LIP, middle);
  };

  return { draw };
};
