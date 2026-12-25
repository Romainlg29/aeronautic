import type { HudPen } from "../HudPen";
import type { HudSituation } from "../HudSituation";

// The moving scale the airspeed and the altitude share

/**
 * A scale that slides past its box.
 * @internal
 */
export type Tape = {
  /** Where its line is, from the middle of the field */
  x: number;
  y: number;

  /** Which way its numbers are: -1 to the left, 1 to the right */
  side: -1 | 1;

  /** Between two ticks, and how many ticks a number is written at */
  tick: number;
  ticksPerNumber: number;

  /** How much of it shows either side of the box, in its unit */
  span: number;

  /** What the box's number is rounded to */
  rounding: number;
};

const HALF_HEIGHT = 0.07;
const SHORT_TICK = 0.005;
const LONG_TICK = 0.009;
const LABEL = 0.013;
const BOX_PADDING = 0.004;
const BOX_CHARACTERS = 5;

const LEFT = { align: "left" } as const;
const RIGHT = { align: "right" } as const;

/** @hot */
const drawBox = (pen: HudPen, tape: Tape, value: number) => {
  const { side } = tape;
  const near = LABEL - BOX_PADDING;
  const far = LABEL + pen.widthOf(BOX_CHARACTERS) + BOX_PADDING;
  const high = pen.characterHeight / 2 + BOX_PADDING;
  const notch = high / 2;

  pen.line(side * near, high, side * far, high);
  pen.line(side * far, high, side * far, -high);
  pen.line(side * far, -high, side * near, -high);
  pen.line(side * near, -high, side * near, -notch);
  pen.line(side * near, -notch, 0, 0);
  pen.line(0, 0, side * near, notch);
  pen.line(side * near, notch, side * near, high);
  pen.number(
    Math.round(value / tape.rounding) * tape.rounding,
    side * LABEL,
    0,
    side < 0 ? RIGHT : LEFT,
  );
};

/**
 * Draw a scale and its box.
 * @param pen What writes it
 * @param situation For the middle of the field
 * @param tape The scale
 * @param value What it reads, in its unit
 * @hot
 * @internal
 */
export const drawTape = (
  pen: HudPen,
  situation: HudSituation,
  tape: Tape,
  value: number,
) => {
  const { side, tick, ticksPerNumber, span } = tape;
  const scale = HALF_HEIGHT / span;
  const clear = pen.characterHeight + BOX_PADDING * 2;
  const first = Math.max(Math.ceil((value - span) / tick), 0);
  const last = Math.floor((value + span) / tick);

  pen.place(tape.x, situation.fieldMiddle + tape.y);

  for (let index = first; index <= last; index++) {
    const y = (index * tick - value) * scale;
    const isNumbered = index % ticksPerNumber === 0;

    pen.line(0, y, side * (isNumbered ? LONG_TICK : SHORT_TICK), y);

    // Behind the box there is no room for two numbers
    if (isNumbered && Math.abs(y) > clear) {
      pen.number(index * tick, side * LABEL, y, side < 0 ? RIGHT : LEFT);
    }
  }

  drawBox(pen, tape, value);
};
