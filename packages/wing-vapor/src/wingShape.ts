import { solve } from "./solve";
import type { VaporAirframe } from "./types";

// The wing as a table, station by station out along the span
// See docs/design/wing-vapor.md

/**
 * Stations from the centreline to the tip.
 */
export const SHAPE_STATIONS = 64;

// Horseshoe vortices per side in the lattice
const LATTICE_PANELS = 24;

/**
 * One wing, station by station. Each array has `SHAPE_STATIONS` entries,
 * station k being `k / (SHAPE_STATIONS - 1)` of the semispan out.
 */
export type WingShape = {
  /** Centreline to tip, metres */
  semispanMeters: number;

  /** Where the wing leaves the body */
  rootSpanMeters: number;

  /** Where the leading edge is, how far aft of the origin */
  leadingMeters: Float32Array;

  chordMeters: Float32Array;

  /** How high the mid-plane is above the origin */
  midMeters: Float32Array;

  /** Thickness over chord */
  thickness: Float32Array;

  /**
   * The spanwise loading c_l c over its mean across the semispan: an
   * elliptic wing's is 4/π √(1 - η²)
   */
  loading: Float32Array;

  /**
   * What the +z wing has more than that and the other has less, where the flow
   * was solved: an elevon's, on top of what a roll or a sideslip biases
   */
  asymmetry?: Float32Array;

  /**
   * A canard ahead of the wing or a tailplane behind it, if the capture
   * found one: its own tips shed their own vortices
   */
  secondary?: SecondarySurface | null;
};

/**
 * A second lifting surface, as the vapour sees it: where its tips are and
 * how big it is.
 * @internal
 */
export type SecondarySurface = {
  /**
   * Ahead of the wing, or another wing, and lifting hard; or behind it,
   * trimming lightly
   */
  kind: "canard" | "tail";

  /** Centreline to its tip */
  semispanMeters: number;

  /** Its tip's leading edge, chord and height */
  tipLeadingMeters: number;
  tipChordMeters: number;
  tipHeightMeters: number;

  /** Both sides, through the body */
  areaSquareMeters: number;
};

/**
 * One station of a wing, interpolated.
 */
export type WingStation = {
  leadingMeters: number;
  chordMeters: number;
  midMeters: number;
  thickness: number;
  loading: number;

  /** What the +z wing has more, and the other less */
  asymmetry: number;
};

/**
 * A wing at one distance out from the centreline, between its stations.
 * @param shape The wing
 * @param span How far out, metres; folded
 * @returns The station
 * @example
 * ```tsx
 * import { shapeStation } from "@aeronautic/wing-vapor/physics";
 * import type { WingShape } from "@aeronautic/wing-vapor/nodes";
 *
 * declare const shape: WingShape;
 *
 * const result = shapeStation(shape, 3);
 *
 * console.log(result);
 * ```
 */
export const shapeStation = (shape: WingShape, span: number): WingStation => {
  const along =
    (Math.min(Math.abs(span) / shape.semispanMeters, 1) *
      (SHAPE_STATIONS - 1)) |
    0;
  const next = Math.min(along + 1, SHAPE_STATIONS - 1);
  const share = Math.min(
    Math.max(
      (Math.abs(span) / shape.semispanMeters) * (SHAPE_STATIONS - 1) - along,
      0,
    ),
    1,
  );

  const lerp = (values: Float32Array) =>
    values[along] + (values[next] - values[along]) * share;

  return {
    leadingMeters: lerp(shape.leadingMeters),
    chordMeters: lerp(shape.chordMeters),
    midMeters: lerp(shape.midMeters),
    thickness: lerp(shape.thickness),
    loading: lerp(shape.loading),
    asymmetry: shape.asymmetry ? lerp(shape.asymmetry) : 0,
  };
};

/**
 * How far out a station is.
 * @param shape The wing
 * @param station Which, 0 to `SHAPE_STATIONS - 1`
 * @returns Metres from the centreline
 * @example
 * ```tsx
 * import { stationSpan } from "@aeronautic/wing-vapor/physics";
 * import type { WingShape } from "@aeronautic/wing-vapor/nodes";
 *
 * declare const shape: WingShape;
 *
 * const result = stationSpan(shape, 8);
 *
 * console.log(result);
 * ```
 */
export const stationSpan = (shape: WingShape, station: number): number =>
  (shape.semispanMeters * station) / (SHAPE_STATIONS - 1);

/**
 * A trapezoidal wing's table, from the airframe's planform.
 * @param airframe The airframe
 * @returns The wing
 * @example
 * ```tsx
 * import { defaultVaporAirframe } from "@aeronautic/wing-vapor";
 * import { trapezoidShape } from "@aeronautic/wing-vapor/physics";
 *
 * const result = trapezoidShape(defaultVaporAirframe());
 *
 * console.log(result);
 * ```
 */
export const trapezoidShape = (airframe: VaporAirframe): WingShape => {
  const semispanMeters = Math.max(airframe.spanMeters / 2, 1e-3);
  const tanSweep = Math.tan(airframe.leadingEdgeSweepRadians);
  const tanDihedral = Math.tan(airframe.dihedralRadians);

  const shape: WingShape = {
    semispanMeters,
    rootSpanMeters: Math.min(
      Math.max(airframe.rootSpanMeters, 0),
      semispanMeters,
    ),
    leadingMeters: new Float32Array(SHAPE_STATIONS),
    chordMeters: new Float32Array(SHAPE_STATIONS),
    midMeters: new Float32Array(SHAPE_STATIONS),
    thickness: new Float32Array(SHAPE_STATIONS).fill(airframe.thickness),
    loading: new Float32Array(SHAPE_STATIONS),
  };

  for (let station = 0; station < SHAPE_STATIONS; station++) {
    const span = stationSpan(shape, station);

    shape.leadingMeters[station] = airframe.apexMeters + span * tanSweep;
    shape.chordMeters[station] =
      airframe.rootChordMeters +
      ((airframe.tipChordMeters - airframe.rootChordMeters) * span) /
        semispanMeters;
    shape.midMeters[station] = airframe.wingHeightMeters + span * tanDihedral;
  }

  shape.loading.set(latticeLoading(shape));

  return shape;
};

/**
 * The wing's planform derived from its table: what the lift and the vortex
 * breakdown read.
 * @param shape The wing
 * @returns Its area, span, mean leading-edge sweep from root to tip, and the
 *   chords at the centreline and the tip
 * @example
 * ```tsx
 * import { shapePlanform } from "@aeronautic/wing-vapor/physics";
 * import type { WingShape } from "@aeronautic/wing-vapor/nodes";
 *
 * declare const shape: WingShape;
 *
 * const { spanMeters, areaSquareMeters } = shapePlanform(shape);
 *
 * console.log(spanMeters, areaSquareMeters);
 * ```
 */
export const shapePlanform = (
  shape: WingShape,
): {
  areaSquareMeters: number;
  spanMeters: number;
  sweepRadians: number;
  rootChordMeters: number;
  tipChordMeters: number;
} => {
  let area = 0;

  for (let station = 1; station < SHAPE_STATIONS; station++) {
    const step = shape.semispanMeters / (SHAPE_STATIONS - 1);

    area +=
      ((shape.chordMeters[station - 1] + shape.chordMeters[station]) / 2) *
      step;
  }

  const root = shapeStation(shape, shape.rootSpanMeters);
  const tip = SHAPE_STATIONS - 1;
  const out = shape.semispanMeters - shape.rootSpanMeters;

  return {
    areaSquareMeters: area * 2,
    spanMeters: shape.semispanMeters * 2,
    sweepRadians:
      out > 1e-3
        ? Math.atan((shape.leadingMeters[tip] - root.leadingMeters) / out)
        : 0,
    rootChordMeters: shape.chordMeters[0],
    tipChordMeters: shape.chordMeters[tip],
  };
};

/**
 * The spanwise loading, from Weissinger's lifting line: a horseshoe vortex on
 * every strip's quarter chord, the flow made tangent at its three-quarter
 * chord. It catches what an elliptic guess cannot: the loading a swept wing
 * piles on its tips, a delta carries inboard, a crank kinks.
 *
 * Incompressible and planar, so its shape and not its size: the lift is the
 * aerodynamics' to work out, this only spreads it along the span.
 * @param shape The wing's leading edges and chords
 * @returns The loading at each station, over its mean
 * @example
 * ```tsx
 * import { latticeLoading } from "@aeronautic/wing-vapor/physics";
 * import type { WingShape } from "@aeronautic/wing-vapor/nodes";
 *
 * declare const shape: WingShape;
 *
 * const result = latticeLoading(shape);
 *
 * console.log(result);
 * ```
 */
export const latticeLoading = (shape: WingShape): Float32Array => {
  const panels = LATTICE_PANELS * 2;
  const semispan = shape.semispanMeters;

  // Cosine spacing, so the tips, where the loading turns fastest, get more
  const edge = (index: number) =>
    -semispan * Math.cos((Math.PI * index) / panels);

  const quarter = (span: number) => {
    const station = shapeStation(shape, span);

    return station.leadingMeters + 0.25 * station.chordMeters;
  };

  const control = Array.from(
    { length: panels },
    (_unused, index): PlanePoint => {
      const span = (edge(index) + edge(index + 1)) / 2;
      const station = shapeStation(shape, span);

      return [station.leadingMeters + 0.75 * station.chordMeters, span];
    },
  );

  // Far enough downstream to be infinite
  const far = semispan * 1e3;

  const matrix = Array.from({ length: panels }, () => new Float64Array(panels));

  for (let i = 0; i < panels; i++) {
    const at = control[i];

    for (let j = 0; j < panels; j++) {
      const za = edge(j);
      const zb = edge(j + 1);
      const xa = quarter(za);
      const xb = quarter(zb);

      matrix[i][j] =
        segment(at, [far, za], [xa, za]) +
        segment(at, [xa, za], [xb, zb]) +
        segment(at, [xb, zb], [far, zb]);
    }
  }

  const circulation = solve(matrix, new Float64Array(panels).fill(1));

  // Onto the stations, both sides folded together
  const centres = control.map(([, span]) => span);
  const loading = new Float32Array(SHAPE_STATIONS);

  for (let station = 0; station < SHAPE_STATIONS; station++) {
    const span = stationSpan(shape, station);

    loading[station] =
      (interpolate(centres, circulation, span) +
        interpolate(centres, circulation, -span)) /
      2;
  }

  // Nothing at the tip itself
  loading[SHAPE_STATIONS - 1] = 0;

  let mean = 0;

  for (let station = 1; station < SHAPE_STATIONS; station++) {
    mean += (loading[station - 1] + loading[station]) / 2;
  }

  mean /= SHAPE_STATIONS - 1;

  for (let station = 0; station < SHAPE_STATIONS; station++) {
    loading[station] = Math.max(loading[station] / (mean || 1), 0);
  }

  return loading;
};

/** A point in the wing's plane: along the chord, then along the span */
type PlanePoint = readonly [x: number, z: number];

/**
 * The normal velocity a straight vortex segment of unit strength induces at a
 * point in its plane: Biot and Savart.
 * @param point The point
 * @param start The segment's start
 * @param end Its end
 * @returns The normal velocity
 */
const segment = (
  point: PlanePoint,
  start: PlanePoint,
  end: PlanePoint,
): number => {
  const fromStart = [point[0] - start[0], point[1] - start[1]];
  const fromEnd = [point[0] - end[0], point[1] - end[1]];

  // Their cross product, which in the plane is normal to it
  const cross = fromStart[0] * fromEnd[1] - fromStart[1] * fromEnd[0];

  if (Math.abs(cross) < 1e-10) return 0;

  const startMeters = Math.hypot(fromStart[0], fromStart[1]);
  const endMeters = Math.hypot(fromEnd[0], fromEnd[1]);
  const along =
    (end[0] - start[0]) *
      (fromStart[0] / startMeters - fromEnd[0] / endMeters) +
    (end[1] - start[1]) * (fromStart[1] / startMeters - fromEnd[1] / endMeters);

  return along / cross / (4 * Math.PI);
};

/**
 * Linear interpolation through sorted points, held at the ends.
 * @param at Where the values are, ascending
 * @param values The values
 * @param x Where to read
 * @returns The value there
 */
const interpolate = (at: number[], values: Float64Array, x: number): number => {
  if (x <= at[0]) return values[0];
  if (x >= at.at(-1)!) return values.at(-1)!;

  let index = 1;

  while (at[index] < x) index++;

  const share = (x - at[index - 1]) / (at[index] - at[index - 1]);

  return values[index - 1] + (values[index] - values[index - 1]) * share;
};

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
