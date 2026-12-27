import { takeSettings } from "@aeronautic/core";
import type { HudPen } from "../HudPen";
import { type HudStyle, type HudSymbol, styledSymbol } from "./symbolTypes";

/**
 * How the boresight is drawn.
 */
export type HudBoresightOptions = HudStyle & {
  /** A `cross`, by default, or the `waterline`: a W, as wings from behind */
  shape?: "cross" | "waterline";

  /** From its middle to its ends. 10 mrad by default */
  sizeRadians?: number;

  /** The cross's own opening in its middle. 3 mrad by default */
  gapRadians?: number;
};

const DEFAULTS: Required<Omit<HudBoresightOptions, keyof HudStyle>> = {
  shape: "cross",
  sizeRadians: 0.01,
  gapRadians: 0.003,
};

/** @hot */
const drawCross = (pen: HudPen, size: number, gap: number) => {
  pen.line(-size, 0, -gap, 0);
  pen.line(gap, 0, size, 0);
  pen.line(0, gap, 0, size);
  pen.line(0, -size, 0, -gap);
};

/** @hot */
const drawWaterline = (pen: HudPen, size: number) => {
  const half = size / 2;
  const quarter = size / 4;

  pen.line(-size, 0, -half, 0);
  pen.line(-half, 0, -quarter, -half);
  pen.line(-quarter, -half, 0, 0);
  pen.line(0, 0, quarter, -half);
  pen.line(quarter, -half, half, 0);
  pen.line(half, 0, size, 0);
};

/**
 * The mark where the nose points.
 * @param options Its shape and size, and its style
 * @returns The symbol
 * @example
 * ```tsx
 * import { Hud, hudBoresight, hudFlightPathMarker } from "@aeronautic/hud";
 *
 * const nose = hudBoresight({ shape: "waterline", sizeRadians: 0.02 });
 * const hud = new Hud({ symbols: [nose, hudFlightPathMarker()] });
 * ```
 */
export const hudBoresight = (options: HudBoresightOptions = {}): HudSymbol => {
  const { shape, sizeRadians, gapRadians } = takeSettings(DEFAULTS, options);

  /** @hot */
  const draw = (pen: HudPen) => {
    if (shape === "waterline") drawWaterline(pen, sizeRadians);
    else drawCross(pen, sizeRadians, gapRadians);
  };

  return styledSymbol("boresight", options, draw);
};
