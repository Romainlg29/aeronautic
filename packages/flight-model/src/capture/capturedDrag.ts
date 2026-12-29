import { type CapturedLift, capturedLift } from "./capturedLift";
import type { FlightData } from "./readFlightData";
import { restingAir } from "./restingAir";

/** What a captured aircraft lifts, and what that costs it in drag. */
export type CapturedDrag = CapturedLift & {
  /** The drag over the dynamic pressure, along the wind, in the lift's order */
  dragSquareMeters: Float32Array;
};

/**
 * The drag of a captured aircraft, for `<Contrails drag={…}>`: its engines then
 * push, and burn, as much as it takes to fly. It has the lift too, and goes
 * wherever `capturedLift` does. The controls are at rest, and nothing is
 * carried.
 * @param data From `readFlightData`
 * @returns The lift and the drag
 * @example
 * ```ts
 * import { capturedDrag, readFlightData } from "@aeronautic/flight-model";
 *
 * export const loadDrag = async (url: string) => {
 *   const response = await fetch(url);
 *
 *   return capturedDrag(readFlightData(await response.arrayBuffer()));
 * };
 * ```
 */
export const capturedDrag = (data: FlightData): CapturedDrag => {
  const lift = capturedLift(data);

  return {
    ...lift,
    dragSquareMeters: lift.liftSquareMeters.map(
      (_unused, entry) => restingAir(data, entry).drag,
    ),
  };
};
