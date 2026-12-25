import type { HudNumberFormat, HudPen, HudTextAlign } from "../HudPen";
import type { HudSituation } from "../HudSituation";
import type { HudPlacement, HudSymbol } from "./symbolTypes";

/**
 * A number a HUD shows.
 */
export type HudReadoutOptions = HudPlacement &
  Pick<HudNumberFormat, "decimals" | "digits"> & {
    /** What it reads, every frame. Allocate nothing in it */
    value: (situation: HudSituation) => number;

    /** Written before it: capitals, digits and `- + . : /` */
    label?: string;

    /** Which side of its position it is on. `left` by default */
    align?: HudTextAlign;
  };

/** How many characters the number is given, when the label is on its left */
const NUMBER_CHARACTERS = 4;

/**
 * A number, with a label if it has one: a Mach number, a load factor, a fuel
 * state.
 * @param options What it reads, its label, and where it is
 * @returns The symbol
 * @example
 * ```tsx
 * import { Hud, hudReadout } from "@aeronautic/hud";
 *
 * const hud = new Hud();
 *
 * hud.addSymbol(
 *   hudReadout({
 *     label: "THR",
 *     value: ({ flight }) => flight.throttle * 100,
 *     position: [0.13, -0.15],
 *   }),
 * );
 * ```
 */
export const hudReadout = ({
  value,
  label = "",
  position: [x, y] = [0, 0],
  align = "left",
  decimals,
  digits,
}: HudReadoutOptions): HudSymbol => {
  const format: HudNumberFormat = { decimals, digits, align: "right" };
  const alone: HudNumberFormat = { decimals, digits, align };

  /** @hot */
  const draw = (pen: HudPen, situation: HudSituation) => {
    const number = value(situation);

    pen.place(x, situation.fieldMiddle + y);

    if (label === "") {
      pen.number(number, 0, 0, alone);

      return;
    }

    // The number's right edge holds still as its digits come and go
    const width = pen.widthOf(label.length + 1 + NUMBER_CHARACTERS);
    const left = align === "left" ? 0 : align === "right" ? -width : -width / 2;

    pen.text(label, left, 0, "left");
    pen.number(number, left + width, 0, format);
  };

  return { draw };
};
