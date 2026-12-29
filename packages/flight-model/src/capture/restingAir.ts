import { leadingEdgeDown } from "../step/captured";
import { CHANNEL, CHANNEL_COUNT } from "./channels";
import type { FlightData } from "./readFlightData";

/**
 * What the air does to a captured aircraft with its controls at rest and its
 * leading-edge flaps where the angle of attack puts them.
 * @param data What was captured
 * @param entry Which angle of which Mach number: every angle of one, then the
 * next's
 * @returns Its lift, across the wind, and its drag, along it: both over the
 * dynamic pressure, m²
 * @internal
 */
export const restingAir = (
  { anglesOfAttackRadians, leadingEdgeFlapRadians, rows }: FlightData,
  entry: number,
): { lift: number; drag: number } => {
  const angle = anglesOfAttackRadians[entry % anglesOfAttackRadians.length];
  const down = leadingEdgeDown(leadingEdgeFlapRadians, angle, 0);
  const at = entry * CHANNEL_COUNT;
  const up =
    rows[at + CHANNEL.up] +
    down *
      (rows[at + CHANNEL.leadingUp] +
        down * rows[at + CHANNEL.leadingSquareUp]);
  const aft =
    rows[at + CHANNEL.aft] +
    down *
      (rows[at + CHANNEL.leadingAft] +
        down * rows[at + CHANNEL.leadingSquareAft]);

  // Off the body's axes and onto the wind's
  return {
    lift: up * Math.cos(angle) - aft * Math.sin(angle),
    drag: up * Math.sin(angle) + aft * Math.cos(angle),
  };
};
