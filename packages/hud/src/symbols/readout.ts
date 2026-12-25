import { devWarn, takeSettings } from "@aeronautic/core";
import type { HudNumberFormat, HudPen, HudTextAlign } from "../HudPen";
import type { HudSituation } from "../HudSituation";
import { NAMED_READOUTS } from "./readoutValues";
import {
  type HudPlacement,
  type HudStyle,
  type HudSymbol,
  styledSymbol,
} from "./symbolTypes";

/**
 * A number a HUD shows.
 */
export type HudReadoutOptions = HudStyle &
  HudPlacement &
  Pick<HudNumberFormat, "decimals" | "digits"> & {
    /**
     * What it reads, every frame. Allocate nothing in it. One with a default
     * readout's `name` needs none: it starts from that one
     */
    value?: (situation: HudSituation) => number;

    /** Written before it: capitals, digits and `- + . : /` */
    label?: string;

    /** Which side of its position it is on. `left` by default */
    align?: HudTextAlign;

    /** How many characters the number after a label is given. 4 by default */
    characters?: number;

    /** Whether it has a box round it. None by default */
    boxed?: boolean;
  };

type Readout = Required<Omit<HudReadoutOptions, keyof HudStyle>>;

const DEFAULTS: Readout = {
  value: () => Number.NaN,
  label: "",
  position: [0, 0],
  align: "left",
  decimals: 0,
  digits: 1,
  characters: 4,
  boxed: false,
};

const BOX_PADDING = 0.004;

/**
 * Put a box round what is written on a line.
 * @hot
 * @internal
 */
export const drawBoxRound = (
  pen: HudPen,
  characters: number,
  align: HudTextAlign,
) => {
  const width = pen.widthOf(characters);
  const left = align === "left" ? 0 : align === "right" ? -width : -width / 2;
  const high = pen.characterHeight / 2 + BOX_PADDING;

  pen.box(left - BOX_PADDING, -high, left + width + BOX_PADDING, high);
};

/**
 * A number, with a label if it has one: a Mach number, a load factor, a fuel
 * state.
 * @param options What it reads, its label, where it is, and its style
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
 *
 * // The default Mach number, elsewhere
 * hud.addSymbol(hudReadout({ name: "mach", position: [0.13, 0.1] }));
 * ```
 */
export const hudReadout = (options: HudReadoutOptions): HudSymbol => {
  const named = NAMED_READOUTS.get(options.name);

  if (!options.value && !named) {
    devWarn(
      "hud:readout",
      'A HUD readout has nothing to read. Give it a value, or a default readout\'s name, "mach" say.',
    );
  }

  const readout = takeSettings(
    takeSettings(DEFAULTS, named ?? options),
    options,
  );
  const { value, label, position, align, decimals, digits, boxed } = readout;
  const format: HudNumberFormat = { decimals, digits, align: "right" };
  const alone: HudNumberFormat = { decimals, digits, align };
  const characters = readout.characters + (label === "" ? 0 : label.length + 1);

  /** @hot */
  const draw = (pen: HudPen, situation: HudSituation) => {
    const number = value(situation);

    pen.place(position[0], situation.fieldMiddle + position[1]);

    if (boxed) drawBoxRound(pen, characters, align);

    if (label === "") {
      pen.number(number, 0, 0, alone);

      return;
    }

    // The number's right edge holds still as its digits come and go
    const width = pen.widthOf(characters);
    const left = align === "left" ? 0 : align === "right" ? -width : -width / 2;

    pen.text(label, left, 0, "left");
    pen.number(number, left + width, 0, format);
  };

  return styledSymbol(undefined, options, draw);
};
