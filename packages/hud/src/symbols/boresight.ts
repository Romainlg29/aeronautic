import type { HudPen } from "../HudPen";
import type { HudSymbol } from "./symbolTypes";

const INNER = 0.003;
const OUTER = 0.01;

/** @hot */
const draw = (pen: HudPen) => {
  pen.line(-OUTER, 0, -INNER, 0);
  pen.line(INNER, 0, OUTER, 0);
  pen.line(0, INNER, 0, OUTER);
  pen.line(0, -OUTER, 0, -INNER);
};

/**
 * The cross where the nose points.
 * @returns The symbol
 * @example
 * ```tsx
 * import { Hud, hudBoresight, hudFlightPathMarker } from "@aeronautic/hud";
 *
 * const hud = new Hud({ symbols: [hudBoresight(), hudFlightPathMarker()] });
 * ```
 */
export const hudBoresight = (): HudSymbol => ({ draw });
