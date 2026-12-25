import { degreesToRadians } from "@aeronautic/core";
import type { HudPen } from "../HudPen";
import type { HudSituation } from "../HudSituation";
import type { HudPlacement, HudSymbol } from "./symbolTypes";

const RADIUS = 0.155;
const SHORT_TICK = 0.005;
const LONG_TICK = 0.009;
const POINTER = 0.007;

/** Where its ticks are, either side, degrees: the longer at 0, 30 and 45 */
const TICKS = [0, 10, 20, 30, 45].map((degrees) => ({
  sine: Math.sin(degreesToRadians(degrees)),
  cosine: Math.cos(degreesToRadians(degrees)),
  outer: RADIUS + (degrees === 10 || degrees === 20 ? SHORT_TICK : LONG_TICK),
}));
const MOST_RADIANS = degreesToRadians(45);

/**
 * The bank, on an arc along the bottom. Its pointer is towards the ground, and
 * stops at 45°.
 * @param placement The middle of the arc, from the middle of the field
 * @returns The symbol
 * @example
 * ```tsx
 * import { Hud, hudBank } from "@aeronautic/hud";
 *
 * const hud = new Hud({ symbols: [hudBank()] });
 * ```
 */
export const hudBank = ({
  position: [x, y] = [0, 0],
}: HudPlacement = {}): HudSymbol => {
  /** @hot */
  const draw = (pen: HudPen, situation: HudSituation) => {
    const middle = situation.fieldMiddle + y;

    pen.place(x, middle);

    for (const { sine, cosine, outer } of TICKS) {
      pen.line(sine * RADIUS, -cosine * RADIUS, sine * outer, -cosine * outer);

      if (sine === 0) continue;

      pen.line(
        -sine * RADIUS,
        -cosine * RADIUS,
        -sine * outer,
        -cosine * outer,
      );
    }

    const bank = Math.min(
      Math.max(situation.bankRadians, -MOST_RADIANS),
      MOST_RADIANS,
    );
    const tip = -RADIUS + 0.002;

    pen.place(x, middle, bank);
    pen.line(0, tip, -POINTER / 1.5, tip + POINTER);
    pen.line(-POINTER / 1.5, tip + POINTER, POINTER / 1.5, tip + POINTER);
    pen.line(POINTER / 1.5, tip + POINTER, 0, tip);
  };

  return { draw };
};
