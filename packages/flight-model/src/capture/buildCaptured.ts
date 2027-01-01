import type { CapturedAirframe, Vec3 } from "../types";
import { sumLoads } from "./additions";
import { CHANNEL, CHANNEL_COUNT } from "./channels";
import type { FlightData } from "./readFlightData";

/** Lift grows straight up to here, whatever the wing */
const STRAIGHT_RADIANS = 0.1;

/** What a radian lifts at each of its Mach numbers, m² */
const liftSlopes = (data: FlightData): Float64Array => {
  const { anglesOfAttackRadians: angles, machs, rows } = data;
  const past = angles.findIndex((angle) => angle >= STRAIGHT_RADIANS);
  const high = past > 0 ? past : angles.length - 1;
  const before = angles.findLastIndex((angle) => angle <= -STRAIGHT_RADIANS);
  const low = Math.min(Math.max(before, 0), high - 1);

  return Float64Array.from(machs, (_unused, mach) => {
    const lift = (angle: number) =>
      rows[(mach * angles.length + angle) * CHANNEL_COUNT + CHANNEL.up];

    return (lift(high) - lift(low)) / (angles[high] - angles[low]);
  });
};

/**
 * Get a captured aircraft's tables ready for the stepping.
 * @param data What was captured
 * @param centreOfMass Where its mass is, in its body's axes
 * @returns The tables, and where its mass is on them
 * @internal
 */
export const buildCaptured = (
  data: FlightData,
  centreOfMass: Vec3,
): CapturedAirframe => {
  const [right, up, aft] = data.centreOfMassMeters;

  return {
    data,
    fromCaptured: [
      centreOfMass[0] - right,
      centreOfMass[1] - up,
      centreOfMass[2] - aft,
    ],
    liftSlopes: liftSlopes(data),
    gearLoads: data.gear && sumLoads([[data.gear, 1]]),
  };
};
