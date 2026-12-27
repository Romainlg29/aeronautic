import type { HudPen, HudTextAlign } from "../HudPen";
import type { HudSituation } from "../HudSituation";
import { drawBoxRound } from "./readout";
import {
  type HudPlacement,
  type HudStyle,
  type HudSymbol,
  styledSymbol,
} from "./symbolTypes";

/**
 * A text a HUD shows.
 */
export type HudTextOptions = HudStyle &
  HudPlacement & {
    /**
     * At most 24 capitals, digits and `- + . : /`. A function is asked every
     * frame: have it choose among texts, not make one
     */
    text: string | ((situation: HudSituation) => string);

    /** Which side of its position it is on. `center` by default */
    align?: HudTextAlign;

    /** Whether it has a box round it. None by default */
    boxed?: boolean;
  };

/**
 * A text: a mode's name, a warning. `visible` says when it shows.
 * @param options What it says, where it is, and its style
 * @returns The symbol
 * @example
 * ```tsx
 * import { Hud, hudText } from "@aeronautic/hud";
 *
 * const hud = new Hud();
 *
 * // Flashing twice a second under 150 m
 * hud.addSymbol(
 *   hudText({
 *     text: "PULL UP",
 *     scale: 2,
 *     chromaticity: [0.64, 0.33],
 *     visible: ({ flight }) =>
 *       flight.altitudeMeters < 150 && performance.now() % 500 < 300,
 *   }),
 * );
 * ```
 */
export const hudText = (options: HudTextOptions): HudSymbol => {
  const { text, align = "center", boxed = false } = options;
  const [x, y] = options.position ?? [0, 0];

  /** @hot */
  const draw = (pen: HudPen, situation: HudSituation) => {
    const written = typeof text === "function" ? text(situation) : text;

    if (written === "") return;

    pen.place(x, situation.fieldMiddle + y);
    pen.text(written, 0, 0, align);

    if (boxed) drawBoxRound(pen, written.length, align);
  };

  return styledSymbol(undefined, options, draw);
};
