import { takeSettings } from "@aeronautic/core";
import type { HudPen } from "../HudPen";
import type { HudUnits } from "../hudOptions";
import type { HudSituation } from "../HudSituation";
import { type HudSymbol, styledSymbol } from "./symbolTypes";
import { createTape, DEFAULT_TAPE, type HudTapeLook, type Tape } from "./tape";

/** Knots, and km/h, in one metre a second */
const PER_METER_PER_SECOND = {
  "knots-feet": 3600 / 1852,
  metric: 3.6,
} as const satisfies Record<HudUnits, number>;

const DEFAULTS: Tape = {
  ...DEFAULT_TAPE,
  position: [-0.125, 0],
  side: "left",
  span: 65,
  leastValue: 0,
};

/**
 * The airspeed, on a scale to the left: calibrated or true, in knots or km/h,
 * as the HUD's settings say.
 * @param options Where it is, how it is divided, in its unit, and its style
 * @returns The symbol
 * @example
 * ```tsx
 * import { Hud, hudAirspeed, hudAltitude } from "@aeronautic/hud";
 *
 * // The numbers alone, in their boxes
 * const hud = new Hud({
 *   symbols: [hudAirspeed({ display: "box" }), hudAltitude({ display: "box" })],
 * });
 * ```
 */
export const hudAirspeed = (options: HudTapeLook = {}): HudSymbol => {
  const drawTape = createTape(takeSettings(DEFAULTS, options));

  /** @hot */
  const draw = (pen: HudPen, situation: HudSituation) =>
    drawTape(
      pen,
      situation,
      situation.airspeedMetersPerSecond *
        PER_METER_PER_SECOND[situation.settings.units],
    );

  return styledSymbol("airspeed", options, draw);
};
