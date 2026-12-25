import type { HudPen } from "../HudPen";
import type { HudUnits } from "../hudOptions";
import type { HudSituation } from "../HudSituation";
import type { HudPlacement, HudSymbol } from "./symbolTypes";
import { drawTape, type Tape } from "./tape";

const FEET_PER_METER = 1 / 0.3048;

const SCALES = {
  "knots-feet": { tick: 100, ticksPerNumber: 5, span: 650, rounding: 10 },
  metric: { tick: 50, ticksPerNumber: 4, span: 250, rounding: 5 },
} as const satisfies Record<HudUnits, Partial<Tape>>;

/**
 * The altitude above sea level, on a scale to the right, in feet or metres.
 * @param placement Where, from the middle of the field
 * @returns The symbol
 * @example
 * ```tsx
 * import { Hud, hudAirspeed, hudAltitude } from "@aeronautic/hud";
 *
 * const hud = new Hud({ symbols: [hudAirspeed(), hudAltitude()] });
 * ```
 */
export const hudAltitude = ({
  position: [x, y] = [0.125, 0],
}: HudPlacement = {}): HudSymbol => {
  const feet: Tape = { x, y, side: 1, ...SCALES["knots-feet"] };
  const meters: Tape = { x, y, side: 1, ...SCALES.metric };

  /** @hot */
  const draw = (pen: HudPen, situation: HudSituation) => {
    const { altitudeMeters } = situation.flight;

    if (situation.settings.units === "metric") {
      drawTape(pen, situation, meters, altitudeMeters);
    } else {
      drawTape(pen, situation, feet, altitudeMeters * FEET_PER_METER);
    }
  };

  return { draw };
};
