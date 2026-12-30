import { type WingShape, SHAPE_STATIONS } from "../wingShape";

// How far along the span the table is smoothed over, as a share of the
// semispan. The flow evens out a step in the planform; a table that kept one
// would draw a wall of vapour standing on the span
const SPAN_SMOOTHING = 0.06;

// Stations either side a feature must reach past to be the wing's own: an
// engine's nacelle or a store's pylon is narrower than nine
/** @internal */
export const POD_STATIONS = 4;

// A biconvex section's median thickness over its maximum: a quarter of the
// chord either side of the middle is thicker than three quarters of the most
/** @internal */
export const MEDIAN_THICKNESS = 0.75;

/**
 * The median of some numbers.
 * @param values The numbers, reordered
 * @returns The median
 * @internal
 */
export const median = (values: number[]): number => {
  values.sort((first, second) => first - second);

  const middle = values.length >> 1;

  return values.length % 2
    ? values[middle]
    : (values[middle - 1] + values[middle]) / 2;
};

/**
 * A straight line through points, by least squares.
 * @param xs Where
 * @param ys What
 * @returns Its intercept and slope
 * @internal
 */
export const fitLine = (xs: number[], ys: number[]): [number, number] => {
  const count = xs.length;

  if (count < 2) {
    return [ys[0] ?? 0, 0];
  }

  const meanX = xs.reduce((sum, value) => sum + value, 0) / count;
  const meanY = ys.reduce((sum, value) => sum + value, 0) / count;

  let covariance = 0;
  let variance = 0;

  for (let index = 0; index < count; index++) {
    covariance += (xs[index] - meanX) * (ys[index] - meanY);
    variance += (xs[index] - meanX) ** 2;
  }

  const slope = variance > 0 ? covariance / variance : 0;

  return [meanY - slope * meanX, slope];
};

/**
 * Smooth the measured wing along the span, from its root to its tip: each
 * station's edges, mid-plane and thickness become a straight line's, fitted
 * over the stations round it with Gaussian weights. A straight edge, a crank
 * or the tip keep their place and slope; a step is evened out over
 * `SPAN_SMOOTHING` of the semispan either side.
 * @param shape The wing, smoothed in place
 * @param from The first station that is wing
 * @internal
 */
export const smoothTable = (shape: WingShape, from: number) => {
  const sigma = SPAN_SMOOTHING * (SHAPE_STATIONS - 1);
  const reach = Math.ceil(3 * sigma);

  const trailing = shape.leadingMeters.map(
    (leading, station) => leading + shape.chordMeters[station],
  );
  const rows = [
    shape.leadingMeters,
    trailing,
    shape.midMeters,
    shape.thickness,
  ].map((row) => Float32Array.from(row));

  for (let station = from; station < SHAPE_STATIONS; station++) {
    const xs: number[] = [];
    const weights: number[] = [];

    for (
      let other = Math.max(station - reach, from);
      other <= Math.min(station + reach, SHAPE_STATIONS - 1);
      other++
    ) {
      xs.push(other - station);
      weights.push(Math.exp(-((other - station) ** 2) / (2 * sigma * sigma)));
    }

    const [leading, trail, mid, thickness] = rows.map(
      (row) =>
        weightedLine(
          xs,
          xs.map((x) => row[station + x]),
          weights,
        )[0],
    );

    shape.leadingMeters[station] = leading;
    shape.chordMeters[station] = Math.max(trail - leading, 1e-3);
    shape.midMeters[station] = mid;
    shape.thickness[station] = thickness;
  }
};

/**
 * A straight line through weighted points, by least squares.
 * @param xs Where
 * @param ys What
 * @param weights How much each counts
 * @returns Its intercept and slope
 */
const weightedLine = (
  xs: number[],
  ys: number[],
  weights: number[],
): [number, number] => {
  let total = 0;
  let meanX = 0;
  let meanY = 0;

  for (let index = 0; index < xs.length; index++) {
    total += weights[index];
    meanX += weights[index] * xs[index];
    meanY += weights[index] * ys[index];
  }

  meanX /= total;
  meanY /= total;

  let covariance = 0;
  let variance = 0;

  for (let index = 0; index < xs.length; index++) {
    covariance += weights[index] * (xs[index] - meanX) * (ys[index] - meanY);
    variance += weights[index] * (xs[index] - meanX) ** 2;
  }

  const slope = variance > 0 ? covariance / variance : 0;

  return [meanY - slope * meanX, slope];
};

/**
 * Take the narrow bumps out of one edge along the span: a morphological
 * opening, which shaves off whatever juts out over fewer than
 * `2 POD_STATIONS + 1` stations and keeps anything wider. A crank or a strake
 * runs on to the root or the tip, so it is kept: the ends are padded with
 * their own values.
 * @param edge The edge at every station, NaN where nothing was seen
 * @param from The first station that is wing
 * @param outward Which way a pod juts: -1 forward, for the leading edge, or
 *   1 aft, for the trailing
 * @returns The edge without its pods
 * @internal
 */
export const withoutPods = (
  edge: number[],
  from: number,
  outward: -1 | 1,
): number[] => {
  const last = edge.length - 1;
  const at = (station: number) =>
    edge[Math.min(Math.max(station, from), last)] * outward;

  // Erode, then dilate, over the same window
  const sweep = (read: (station: number) => number, pick: typeof Math.min) =>
    edge.map((value, station) => {
      if (station < from || Number.isNaN(value)) return value * outward;

      let picked = read(station);

      for (let offset = -POD_STATIONS; offset <= POD_STATIONS; offset++) {
        const other = read(station + offset);

        if (!Number.isNaN(other)) picked = pick(picked, other);
      }

      return picked;
    });

  const eroded = sweep(at, Math.min);
  const opened = sweep(
    (station) => eroded[Math.min(Math.max(station, from), last)],
    Math.max,
  );

  return opened.map((value, station) =>
    station < from || Number.isNaN(edge[station])
      ? edge[station]
      : value * outward,
  );
};
