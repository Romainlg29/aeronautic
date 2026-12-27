import { takeSettings } from "@aeronautic/core";
import type { HudPen } from "../HudPen";
import type { HudSituation } from "../HudSituation";
import {
  type HudPlacement,
  type HudStyle,
  type HudSymbol,
  styledSymbol,
} from "./symbolTypes";

/**
 * How a scale that slides past its box is drawn.
 */
export type HudTapeLook = HudStyle &
  HudPlacement & {
    /** Which side of its line its numbers are on */
    side?: "left" | "right";

    /** `full` by default; or the `scale` without its box; or the `box` alone */
    display?: "full" | "scale" | "box";

    /** From its bottom to its top. 0.14 by default */
    heightRadians?: number;

    /** How much of it shows either side of its box, in what it is written in */
    span?: number;

    /** Between two ticks, in the same */
    tick?: number;

    /** How many ticks from one number to the next */
    ticksPerNumber?: number;

    /** What the box's number is rounded to */
    rounding?: number;

    /** Digits after the point. None by default */
    decimals?: number;

    /** How many characters the box is wide. 5 by default */
    boxCharacters?: number;

    /** Written over it: capitals, digits and `- + . : /` */
    label?: string;

    /** Where the scale starts: it has no ticks under it */
    leastValue?: number;
  };

/**
 * A scale of your own.
 */
export type HudTapeOptions = HudTapeLook & {
  /** What it reads, every frame. Allocate nothing in it */
  value: (situation: HudSituation) => number;
};

/**
 * What the scale shows, every number of it filled in.
 * @internal
 */
export type Tape = Required<Omit<HudTapeLook, keyof HudStyle>>;

/** @internal */
export const DEFAULT_TAPE: Tape = {
  position: [0, 0],
  side: "right",
  display: "full",
  heightRadians: 0.14,
  span: 50,
  tick: 10,
  ticksPerNumber: 5,
  rounding: 1,
  decimals: 0,
  boxCharacters: 5,
  label: "",
  leastValue: -Infinity,
};

const SHORT_TICK = 0.005;
const LONG_TICK = 0.009;
const LABEL = 0.013;
const BOX_PADDING = 0.004;

/** @hot */
const drawBox = (
  pen: HudPen,
  { boxCharacters, display }: Tape,
  side: number,
) => {
  const near = side * (LABEL - BOX_PADDING);
  const far = side * (LABEL + pen.widthOf(boxCharacters) + BOX_PADDING);
  const high = pen.characterHeight / 2 + BOX_PADDING;
  const notch = high / 2;

  if (display === "box") {
    pen.box(near, -high, far, high);

    return;
  }

  pen.line(near, high, far, high);
  pen.line(far, high, far, -high);
  pen.line(far, -high, near, -high);
  pen.line(near, -high, near, -notch);
  pen.line(near, -notch, 0, 0);
  pen.line(0, 0, near, notch);
  pen.line(near, notch, near, high);
};

/**
 * What draws a scale, and its box.
 * @param tape The scale
 * @returns Draws it at a value, in its own unit
 * @internal
 */
export const createTape = (tape: Tape) => {
  const { position, tick, ticksPerNumber, span, rounding, display } = tape;
  const side = tape.side === "left" ? -1 : 1;
  const half = tape.heightRadians / 2;
  const format = {
    decimals: tape.decimals,
    align: side < 0 ? "right" : "left",
  } as const;

  /** @hot */
  const drawScale = (pen: HudPen, value: number) => {
    const clear =
      display === "full" ? pen.characterHeight + BOX_PADDING * 2 : 0;
    const first = Math.ceil(Math.max(value - span, tape.leastValue) / tick);
    const last = Math.floor((value + span) / tick);

    for (let index = first; index <= last; index++) {
      const y = ((index * tick - value) / span) * half;
      const isNumbered = index % ticksPerNumber === 0;

      pen.line(0, y, side * (isNumbered ? LONG_TICK : SHORT_TICK), y);

      // Behind the box there is no room for two numbers
      if (isNumbered && Math.abs(y) >= clear) {
        pen.number(index * tick, side * LABEL, y, format);
      }
    }
  };

  /** @hot */
  return (pen: HudPen, situation: HudSituation, value: number) => {
    pen.place(position[0], situation.fieldMiddle + position[1]);

    if (!Number.isFinite(value)) return;
    if (display !== "box") drawScale(pen, value);

    if (display !== "scale") {
      drawBox(pen, tape, side);
      pen.number(
        Math.round(value / rounding) * rounding,
        side * LABEL,
        0,
        format,
      );
    }

    if (tape.label !== "") {
      const top = display === "box" ? BOX_PADDING * 2 : half;

      pen.text(
        tape.label,
        side * LABEL,
        top + pen.characterHeight,
        format.align,
      );
    }
  };
};

/**
 * A scale of your own that slides past its box: a radar altitude, an engine's
 * temperature.
 * @param options What it reads, how it is divided and where it is
 * @returns The symbol
 * @example
 * ```tsx
 * import { Hud, hudTape } from "@aeronautic/hud";
 *
 * const hud = new Hud();
 *
 * hud.addSymbol(
 *   hudTape({
 *     label: "THR",
 *     value: ({ flight }) => flight.throttle * 100,
 *     position: [0.05, -0.05],
 *     heightRadians: 0.08,
 *     leastValue: 0,
 *   }),
 * );
 * ```
 */
export const hudTape = ({ value, ...options }: HudTapeOptions): HudSymbol => {
  const draw = createTape(takeSettings(DEFAULT_TAPE, options));

  return styledSymbol(undefined, options, (pen, situation) =>
    draw(pen, situation, value(situation)),
  );
};
