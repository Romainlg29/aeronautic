import { leadingEdgeDown } from "../step/captured";
import type { FlightData } from "./readFlightData";
import type { FlightLiftStrips } from "./readLiftSpread";

/**
 * Where a captured aircraft's lift is, out along its wing: `strips` says how
 * each thing that lifts is spread, and the rest how much of each there is.
 */
export type CapturedLiftSpread = {
  /** Where each strip starts, and the last ends, metres out */
  edgesMeters: Float32Array;
  strips: FlightLiftStrips;

  /**
   * How much there is of `strips.alpha`: every angle of a Mach number, then the
   * next's. With the vortices and the leading-edge flaps it makes the lift
   */
  attached: Float32Array;

  /** What the vortices lift, both wings together, in the same order */
  vortexSquareMeters: Float32Array;

  /** How much of the leading-edge flaps' is on at each angle of attack */
  leadingEdge: Float32Array;

  /** How much of a control's is left at each */
  controls: Float32Array;
};

/** Both sides together, at one Mach number */
const sumStrips = (strips: Float32Array, mach: number, entries: number) => {
  let sum = 0;

  for (let entry = mach * entries; entry < (mach + 1) * entries; entry++) {
    sum += strips[entry];
  }

  return 2 * sum;
};

/**
 * Work out how much of each thing lifts, for all of them to add up to the lift.
 * @param data What was captured, its spread included
 * @param liftSquareMeters Its lift across the wind
 * @returns The spread, or null if the file has none
 * @internal
 */
export const spreadLift = (
  data: FlightData,
  liftSquareMeters: Float32Array,
): CapturedLiftSpread | null => {
  const { anglesOfAttackRadians, leadingEdgeFlapRadians, liftSpread } = data;

  if (!liftSpread) return null;

  const { edgesMeters, strips } = liftSpread;
  const entries = edgesMeters.length;
  const angles = anglesOfAttackRadians.length;
  const across = anglesOfAttackRadians.map((angle) => Math.cos(angle));

  // On an aircraft upside down in the wind they do nothing worth drawing
  const controls = liftSpread.controls.map(
    (left, angle) => left * Math.max(across[angle], 0),
  );
  const leadingEdge = controls.map(
    (left, angle) =>
      left *
      leadingEdgeDown(leadingEdgeFlapRadians, anglesOfAttackRadians[angle], 0),
  );
  const vortexSquareMeters = liftSpread.vortexSquareMeters.map(
    (up, entry) => up * across[entry % angles],
  );
  const attached = liftSquareMeters.map((lift, entry) => {
    const mach = Math.floor(entry / angles);
    const flaps =
      leadingEdge[entry % angles] *
      sumStrips(strips.leadingEdge, mach, entries);

    return (
      (lift - vortexSquareMeters[entry] - flaps) /
      Math.max(sumStrips(strips.alpha, mach, entries), 1e-6)
    );
  });

  return {
    edgesMeters,
    strips,
    attached,
    vortexSquareMeters,
    leadingEdge,
    controls,
  };
};
