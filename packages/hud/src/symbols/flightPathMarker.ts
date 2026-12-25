import type { HudPen } from "../HudPen";
import type { HudSituation } from "../HudSituation";
import type { HudSymbol } from "./symbolTypes";

const RADIUS = 0.005;
const WING = 0.015;
const TAIL = 0.011;

/** How far inside the field it is held, once it would leave it */
const MARGIN = 0.02;

/** @hot */
const draw = (pen: HudPen, situation: HudSituation) => {
  const { flightPathX, flightPathY } = situation;
  const x = Math.min(
    Math.max(flightPathX, situation.fieldLeft + MARGIN),
    situation.fieldRight - MARGIN,
  );
  const y = Math.min(
    Math.max(flightPathY, situation.fieldBottom + MARGIN),
    situation.fieldTop - MARGIN,
  );

  pen.place(x, y);
  pen.circle(0, 0, RADIUS);
  pen.line(-WING, 0, -RADIUS, 0);
  pen.line(RADIUS, 0, WING, 0);
  pen.line(0, RADIUS, 0, TAIL);

  // Held at the edge it is not where the aircraft goes: crossed out
  if (x !== flightPathX || y !== flightPathY) {
    pen.line(-RADIUS * 2, -RADIUS * 2, RADIUS * 2, RADIUS * 2);
    pen.line(-RADIUS * 2, RADIUS * 2, RADIUS * 2, -RADIUS * 2);
  }
};

/**
 * The small aircraft where the aircraft is going: what it lies on is what it
 * will fly into. Past the edge of the field it is held there, crossed out.
 * @returns The symbol
 * @example
 * ```tsx
 * import { Hud, hudFlightPathMarker } from "@aeronautic/hud";
 *
 * const hud = new Hud({ symbols: [hudFlightPathMarker()] });
 * ```
 */
export const hudFlightPathMarker = (): HudSymbol => ({ draw });
