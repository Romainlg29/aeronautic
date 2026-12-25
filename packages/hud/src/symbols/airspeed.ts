import type { HudPen } from "../HudPen";
import type { HudUnits } from "../hudOptions";
import type { HudSituation } from "../HudSituation";
import type { HudPlacement, HudSymbol } from "./symbolTypes";
import { drawTape, type Tape } from "./tape";

/** Knots, and km/h, in one metre a second */
const PER_METER_PER_SECOND = {
  "knots-feet": 3600 / 1852,
  metric: 3.6,
} as const satisfies Record<HudUnits, number>;

/**
 * The airspeed, on a scale to the left: calibrated or true, in knots or km/h,
 * as the HUD's settings say.
 * @param placement Where, from the middle of the field
 * @returns The symbol
 * @example
 * ```tsx
 * import { Hud, hudAirspeed, hudAltitude } from "@aeronautic/hud";
 *
 * const hud = new Hud({ symbols: [hudAirspeed(), hudAltitude()] });
 * ```
 */
export const hudAirspeed = ({
  position: [x, y] = [-0.125, 0],
}: HudPlacement = {}): HudSymbol => {
  const tape: Tape = {
    x,
    y,
    side: -1,
    tick: 10,
    ticksPerNumber: 5,
    span: 65,
    rounding: 1,
  };

  /** @hot */
  const draw = (pen: HudPen, situation: HudSituation) =>
    drawTape(
      pen,
      situation,
      tape,
      situation.airspeedMetersPerSecond *
        PER_METER_PER_SECOND[situation.settings.units],
    );

  return { draw };
};
