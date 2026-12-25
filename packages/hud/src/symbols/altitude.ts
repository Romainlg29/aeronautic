import { takeSettings } from "@aeronautic/core";
import type { HudPen } from "../HudPen";
import type { HudSituation } from "../HudSituation";
import { type HudSymbol, styledSymbol } from "./symbolTypes";
import { createTape, DEFAULT_TAPE, type HudTapeLook, type Tape } from "./tape";

const FEET_PER_METER = 1 / 0.3048;

const FEET: Tape = {
  ...DEFAULT_TAPE,
  position: [0.125, 0],
  tick: 100,
  span: 650,
  rounding: 10,
  leastValue: 0,
};

const METERS: Tape = {
  ...FEET,
  tick: 50,
  ticksPerNumber: 4,
  span: 250,
  rounding: 5,
};

/**
 * The altitude above sea level, on a scale to the right, in feet or metres.
 * @param options Where it is, how it is divided, in its unit, and its style
 * @returns The symbol
 * @example
 * ```tsx
 * import { Hud, hudAirspeed, hudAltitude } from "@aeronautic/hud";
 *
 * const altitude = hudAltitude({ heightRadians: 0.2, span: 1000 });
 * const hud = new Hud({ symbols: [hudAirspeed(), altitude] });
 * ```
 */
export const hudAltitude = (options: HudTapeLook = {}): HudSymbol => {
  const drawFeet = createTape(takeSettings(FEET, options));
  const drawMeters = createTape(takeSettings(METERS, options));

  /** @hot */
  const draw = (pen: HudPen, situation: HudSituation) => {
    const { altitudeMeters } = situation.flight;

    if (situation.settings.units === "metric") {
      drawMeters(pen, situation, altitudeMeters);
    } else {
      drawFeet(pen, situation, altitudeMeters * FEET_PER_METER);
    }
  };

  return styledSymbol("altitude", options, draw);
};
