import type { FlightData } from "./readFlightData";
import { restingAir } from "./restingAir";
import { type CapturedLiftSpread, spreadLift } from "./spreadLift";

/** What a captured aircraft lifts, at each angle of each Mach number. */
export type CapturedLift = {
  /** Both growing */
  machs: Float32Array;
  anglesOfAttackRadians: Float32Array;

  /**
   * The lift over the dynamic pressure, across the wind: every angle of a
   * Mach number, then the next's
   */
  liftSquareMeters: Float32Array;

  /**
   * Where along the wing it is, and what the controls add to it. null in a file
   * from before that was saved
   */
  spread: CapturedLiftSpread | null;
};

/**
 * What a captured aircraft lifts, for `<WingVaporCapture lift={…}>`: its vapor
 * and its spray are then as strong as the lift it was captured with, and where
 * that is. The leading-edge flaps follow the angle.
 * @param data From `readFlightData`
 * @returns The lift
 * @example
 * ```ts
 * import { capturedLift, readFlightData } from "@aeronautic/flight-model";
 *
 * export const loadLift = async (url: string) => {
 *   const response = await fetch(url);
 *
 *   return capturedLift(readFlightData(await response.arrayBuffer()));
 * };
 * ```
 */
export const capturedLift = (data: FlightData): CapturedLift => {
  const { machs, anglesOfAttackRadians } = data;
  const angles = anglesOfAttackRadians.length;
  const liftSquareMeters = new Float32Array(machs.length * angles);

  for (let entry = 0; entry < liftSquareMeters.length; entry++) {
    liftSquareMeters[entry] = restingAir(data, entry).lift;
  }

  return {
    machs,
    anglesOfAttackRadians,
    liftSquareMeters,
    spread: data.liftSpread && spreadLift(data, liftSquareMeters),
  };
};
