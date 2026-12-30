import { SHAPE_STATIONS, type WingShape } from "@aeronautic/core";

// Stations a sweep is measured across: a captured edge is stepped by its
// views' pixels, and one station to the next would read the steps
const SWEEP_STATIONS = 4;

// The least the cosine is taken as, for an edge that jumps
const LEAST_EDGE_COS = 0.2;

/**
 * The cosine of the sweep of a wing's edges where they are swept the most.
 * @param shape The wing
 * @returns The least cosine, along the leading and the trailing edge
 * @internal
 */
export const leastEdgeCos = ({
  semispanMeters,
  leadingMeters,
  chordMeters,
}: WingShape): number => {
  const runMeters = (semispanMeters * SWEEP_STATIONS) / (SHAPE_STATIONS - 1);
  let steepest = 0;

  for (let k = SWEEP_STATIONS; k < SHAPE_STATIONS; k++) {
    const from = k - SWEEP_STATIONS;
    const leading = leadingMeters[k] - leadingMeters[from];
    const trailing = leading + chordMeters[k] - chordMeters[from];

    steepest = Math.max(steepest, Math.abs(leading), Math.abs(trailing));
  }

  return Math.max(runMeters / Math.hypot(runMeters, steepest), LEAST_EDGE_COS);
};
