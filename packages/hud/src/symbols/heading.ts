import { radiansToDegrees } from "@aeronautic/core";
import type { HudPen } from "../HudPen";
import type { HudSituation } from "../HudSituation";
import type { HudPlacement, HudSymbol } from "./symbolTypes";

const RADIANS_PER_DEGREE_SHOWN = 0.005;
const SPAN_DEGREES = 15;
const TICK_DEGREES = 5;
const SHORT_TICK = 0.004;
const LONG_TICK = 0.007;
const LABEL = 0.015;
const CARET = 0.006;

const TWO_DIGITS = { digits: 2 };
const THREE_DIGITS = { digits: 3 };

/**
 * A compass bearing, 0 to 359.
 * @hot
 */
const wrap = (degrees: number) => ((degrees % 360) + 360) % 360;

/**
 * The heading, on a scale along the top: a number every ten degrees, as a
 * runway's, and the heading itself under it.
 * @param placement Where, from the middle of the field
 * @returns The symbol
 * @example
 * ```tsx
 * import { Hud, hudHeading } from "@aeronautic/hud";
 *
 * // Along the bottom
 * const hud = new Hud({ symbols: [hudHeading({ position: [0, -0.15] })] });
 * ```
 */
export const hudHeading = ({
  position: [x, y] = [0, 0.165],
}: HudPlacement = {}): HudSymbol => {
  /** @hot */
  const draw = (pen: HudPen, situation: HudSituation) => {
    const heading = radiansToDegrees(situation.headingRadians);
    const first = Math.ceil((heading - SPAN_DEGREES) / TICK_DEGREES);
    const last = Math.floor((heading + SPAN_DEGREES) / TICK_DEGREES);

    pen.place(x, situation.fieldMiddle + y);

    for (let index = first; index <= last; index++) {
      const at = (index * TICK_DEGREES - heading) * RADIANS_PER_DEGREE_SHOWN;
      const isNumbered = index % 2 === 0;

      pen.line(at, 0, at, isNumbered ? LONG_TICK : SHORT_TICK);

      if (isNumbered) {
        pen.number(wrap(index * TICK_DEGREES) / 10, at, LABEL, TWO_DIGITS);
      }
    }

    pen.line(0, -CARET / 3, -CARET, -CARET * 1.5);
    pen.line(0, -CARET / 3, CARET, -CARET * 1.5);
    pen.number(wrap(Math.round(heading)), 0, -LABEL - CARET / 2, THREE_DIGITS);
  };

  return { draw };
};
