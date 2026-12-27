import { takeSettings } from "@aeronautic/core";
import type { HudPen } from "../HudPen";
import type { HudSituation } from "../HudSituation";
import { type HudStyle, type HudSymbol, styledSymbol } from "./symbolTypes";

/**
 * How the flight path marker is drawn.
 */
export type HudFlightPathMarkerOptions = HudStyle & {
  /** Its body's. 5 mrad by default */
  radiusRadians?: number;

  /** From its middle to a wing's tip. 15 mrad by default */
  wingRadians?: number;

  /** From its middle to its fin's top. 11 mrad by default */
  tailRadians?: number;

  /**
   * Whether it is held at the field's edge, crossed out, rather than go past
   * it. It is by default
   */
  heldInField?: boolean;
};

const DEFAULTS: Required<Omit<HudFlightPathMarkerOptions, keyof HudStyle>> = {
  radiusRadians: 0.005,
  wingRadians: 0.015,
  tailRadians: 0.011,
  heldInField: true,
};

/** How far inside the field it is held, once it would leave it */
const MARGIN = 0.02;

/** @hot */
const hold = (value: number, least: number, most: number) =>
  Math.min(Math.max(value, least + MARGIN), most - MARGIN);

/**
 * The small aircraft where the aircraft is going: what it lies on is what it
 * will fly into. Past the edge of the field it is held there, crossed out.
 * @param options Its shape, and its style
 * @returns The symbol
 * @example
 * ```tsx
 * import { Hud, hudFlightPathMarker } from "@aeronautic/hud";
 *
 * const marker = hudFlightPathMarker({ wingRadians: 0.02, brightness: 1.5 });
 * const hud = new Hud({ symbols: [marker] });
 * ```
 */
export const hudFlightPathMarker = (
  options: HudFlightPathMarkerOptions = {},
): HudSymbol => {
  const {
    radiusRadians: radius,
    wingRadians: wing,
    tailRadians: tail,
    heldInField,
  } = takeSettings(DEFAULTS, options);
  const cross = radius * 2;

  /** @hot */
  const draw = (pen: HudPen, situation: HudSituation) => {
    const { flightPathX, flightPathY } = situation;
    const x = heldInField
      ? hold(flightPathX, situation.fieldLeft, situation.fieldRight)
      : flightPathX;
    const y = heldInField
      ? hold(flightPathY, situation.fieldBottom, situation.fieldTop)
      : flightPathY;

    pen.place(x, y);
    pen.circle(0, 0, radius);
    pen.line(-wing, 0, -radius, 0);
    pen.line(radius, 0, wing, 0);
    pen.line(0, radius, 0, tail);

    // Held at the edge it is not where the aircraft goes: crossed out
    if (x !== flightPathX || y !== flightPathY) {
      pen.line(-cross, -cross, cross, cross);
      pen.line(-cross, cross, cross, -cross);
    }
  };

  return styledSymbol("flightPathMarker", options, draw);
};
