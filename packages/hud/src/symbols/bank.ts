import { degreesToRadians, takeSettings } from "@aeronautic/core";
import type { HudPen } from "../HudPen";
import type { HudSituation } from "../HudSituation";
import {
  type HudPlacement,
  type HudStyle,
  type HudSymbol,
  styledSymbol,
} from "./symbolTypes";

/**
 * How the bank is drawn.
 */
export type HudBankOptions = HudStyle &
  HudPlacement & {
    /** Where its arc is: the `bottom`, by default, or the `top` */
    side?: "bottom" | "top";

    /** Its arc's. 0.155 by default */
    radiusRadians?: number;

    /** Where its pointer stops. 45° by default */
    mostRadians?: number;

    /** Where its ticks are, on both sides: 0, 10°, 20°, 30° and 45° */
    ticksRadians?: readonly number[];
  };

const SHORT_TICK = 0.005;
const LONG_TICK = 0.009;
const POINTER = 0.007;

/** The ticks at no bank and from here on are the longer ones */
const LONG_FROM = degreesToRadians(30) - 1e-6;

const DEFAULTS: Required<Omit<HudBankOptions, keyof HudStyle>> = {
  position: [0, 0],
  side: "bottom",
  radiusRadians: 0.155,
  mostRadians: degreesToRadians(45),
  ticksRadians: [0, 10, 20, 30, 45].map((degrees) => degreesToRadians(degrees)),
};

/** Its ticks, on both sides, from where to where. */
const ticksOf = (radius: number, up: number, angles: readonly number[]) => {
  const both = new Set(angles.flatMap((angle) => [angle, -angle || 0]));

  return [...both].map((angle) => {
    const isLong = angle === 0 || Math.abs(angle) >= LONG_FROM;
    const outer = radius + (isLong ? LONG_TICK : SHORT_TICK);

    return {
      x: Math.sin(angle) * radius,
      y: up * Math.cos(angle) * radius,
      toX: Math.sin(angle) * outer,
      toY: up * Math.cos(angle) * outer,
    };
  });
};

/**
 * The bank, on an arc along the bottom, its pointer towards the ground; or
 * along the top, towards the sky.
 * @param options Its arc, its ticks, where its middle is, and its style
 * @returns The symbol
 * @example
 * ```tsx
 * import { degreesToRadians } from "@aeronautic/core";
 * import { Hud, hudBank } from "@aeronautic/hud";
 *
 * const bank = hudBank({ side: "top", mostRadians: degreesToRadians(60) });
 * const hud = new Hud({ symbols: [bank] });
 * ```
 */
export const hudBank = (options: HudBankOptions = {}): HudSymbol => {
  const settings = takeSettings(DEFAULTS, options);
  const { position, radiusRadians: radius, mostRadians: most } = settings;
  const up = settings.side === "top" ? 1 : -1;
  const ticks = ticksOf(radius, up, settings.ticksRadians);
  const tip = up * (radius - 0.002);
  const foot = tip - up * POINTER;

  /** @hot */
  const draw = (pen: HudPen, situation: HudSituation) => {
    const y = situation.fieldMiddle + position[1];

    pen.place(position[0], y);

    for (const tick of ticks) pen.line(tick.x, tick.y, tick.toX, tick.toY);

    pen.place(
      position[0],
      y,
      Math.min(Math.max(situation.bankRadians, -most), most),
    );
    pen.line(0, tip, -POINTER / 1.5, foot);
    pen.line(-POINTER / 1.5, foot, POINTER / 1.5, foot);
    pen.line(POINTER / 1.5, foot, 0, tip);
  };

  return styledSymbol("bank", options, draw);
};
