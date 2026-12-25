import {
  degreesToRadians,
  radiansToDegrees,
  takeSettings,
} from "@aeronautic/core";
import type { HudPen } from "../HudPen";
import type { HudSituation } from "../HudSituation";
import {
  type HudPlacement,
  type HudStyle,
  type HudSymbol,
  styledSymbol,
} from "./symbolTypes";

/**
 * How the heading is drawn.
 */
export type HudHeadingOptions = HudStyle &
  HudPlacement & {
    /**
     * What it is of: where the nose points, `heading`, by default, or the
     * `track`, where the aircraft goes
     */
    reference?: "heading" | "track";

    /** `full` by default; or the `scale` alone; or the number, `box`ed */
    display?: "full" | "scale" | "box";

    /** Which side of the line its scale is: `above` by default */
    side?: "above" | "below";

    /** How wide it is on the glass. 0.15 by default */
    widthRadians?: number;

    /** How much of the compass shows in it. 30° by default */
    spanRadians?: number;

    /** Between two ticks. 5° by default */
    tickRadians?: number;

    /** How many ticks from one number to the next. 2 by default */
    ticksPerNumber?: number;
  };

const DEFAULTS: Required<Omit<HudHeadingOptions, keyof HudStyle>> = {
  position: [0, 0.165],
  reference: "heading",
  display: "full",
  side: "above",
  widthRadians: 0.15,
  spanRadians: degreesToRadians(30),
  tickRadians: degreesToRadians(5),
  ticksPerNumber: 2,
};

const SHORT_TICK = 0.004;
const LONG_TICK = 0.007;
const LABEL = 0.015;
const CARET = 0.006;
const BOX_PADDING = 0.004;

const TWO_DIGITS = { digits: 2 };
const THREE_DIGITS = { digits: 3 };

/**
 * A compass bearing, 0 to 359.
 * @hot
 */
const wrap = (degrees: number) => ((degrees % 360) + 360) % 360;

/** @hot */
const drawNumber = (pen: HudPen, heading: number, y: number) =>
  pen.number(wrap(Math.round(heading)), 0, y, THREE_DIGITS);

/** The scale: every number a tenth, as a runway's, if they all are tens. */
const createScale = (
  options: Required<Omit<HudHeadingOptions, keyof HudStyle>>,
  up: number,
) => {
  const { widthRadians, ticksPerNumber } = options;
  const tick = radiansToDegrees(options.tickRadians);
  const half = radiansToDegrees(options.spanRadians) / 2;
  const between = Math.round(tick * ticksPerNumber * 1e6) / 1e6;
  const divisor = between % 10 === 0 ? 10 : 1;
  const format = divisor === 10 ? TWO_DIGITS : THREE_DIGITS;

  /** @hot */
  return (pen: HudPen, heading: number) => {
    const last = Math.floor((heading + half) / tick);

    for (
      let index = Math.ceil((heading - half) / tick);
      index <= last;
      index++
    ) {
      const at = ((index * tick - heading) / half) * (widthRadians / 2);
      const isNumbered = index % ticksPerNumber === 0;

      pen.line(at, 0, at, up * (isNumbered ? LONG_TICK : SHORT_TICK));

      if (isNumbered) {
        const degrees = wrap(Math.round(index * tick));

        pen.number(degrees / divisor, at, up * LABEL, format);
      }
    }

    pen.line(0, (-up * CARET) / 3, -CARET, -up * CARET * 1.5);
    pen.line(0, (-up * CARET) / 3, CARET, -up * CARET * 1.5);
  };
};

/**
 * The heading, on a scale along the top: a number every ten degrees, as a
 * runway's, and the heading itself under it.
 * @param options Where it is, how it is divided, and its style
 * @returns The symbol
 * @example
 * ```tsx
 * import { Hud, hudHeading } from "@aeronautic/hud";
 *
 * // Along the bottom, its numbers under it
 * const heading = hudHeading({ position: [0, -0.15], side: "below" });
 * const hud = new Hud({ symbols: [heading] });
 * ```
 */
export const hudHeading = (options: HudHeadingOptions = {}): HudSymbol => {
  const settings = takeSettings(DEFAULTS, options);
  const { position, reference, display } = settings;
  const up = settings.side === "above" ? 1 : -1;
  const drawScale = createScale(settings, up);

  /** @hot */
  const draw = (pen: HudPen, situation: HudSituation) => {
    const heading = radiansToDegrees(
      reference === "track" ? situation.trackRadians : situation.headingRadians,
    );

    pen.place(position[0], situation.fieldMiddle + position[1]);

    if (display === "box") {
      const wide = pen.widthOf(3) / 2 + BOX_PADDING;
      const high = pen.characterHeight / 2 + BOX_PADDING;

      pen.box(-wide, -high, wide, high);
      drawNumber(pen, heading, 0);

      return;
    }

    drawScale(pen, heading);

    if (display === "full") {
      drawNumber(pen, heading, up * (-LABEL - CARET / 2));
    }
  };

  return styledSymbol("heading", options, draw);
};
