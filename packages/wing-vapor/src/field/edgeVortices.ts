import { LEADING_EDGE_VORTEX_SPAN } from "../aerodynamics";
import {
  BURST_LENGTH,
  BURST_LOSS,
  BURST_SWELL,
  EDGE_MOST_DEFICIT,
  EDGE_SURFACE,
} from "../vaporConstants";
import { type VaporGeometry, type EdgePath } from "../vaporTypes";
import { clamped, smoothstep } from "../math";
import {
  SHAPE_STATIONS,
  type WingShape,
  stationSpan,
  shapeStation,
} from "@aeronautic/core";
import { sideLoading } from "./tipVortices";

/**
 * The leading-edge vortex's deficit at one point.
 * @param field The field
 * @param x Aft
 * @param y Up
 * @param z Out along the span; folded
 * @returns The deficit
 * @example
 * ```tsx
 * import { type VaporState, edgeDeficit } from "@aeronautic/wing-vapor/physics";
 *
 * declare const state: VaporState;
 *
 * const result = edgeDeficit(state, 2, 0.5, 3);
 *
 * console.log(result);
 * ```
 */
export const edgeDeficit = (
  { field, path }: VaporGeometry,
  x: number,
  y: number,
  z: number,
): number => {
  const along = x - field.edgeApexMeters;

  if (along <= 0 || field.edgeWell <= 0) {
    return 0;
  }

  const onWing = Math.min(along, field.edgeLengthMeters);
  const past = along - onWing;

  const at = edgeAt(path, onWing / Math.max(field.edgeLengthMeters, 1e-3));

  const vy =
    at.surfaceMeters +
    field.edgeHeight * at.reachMeters +
    past * (field.sinAlpha / Math.max(field.cosAlpha, 0.1));

  const r2 = (y - vy) ** 2 + (Math.abs(z) - at.spanMeters) ** 2;

  const burst = smoothstep(
    field.edgeBurstMeters,
    field.edgeBurstMeters + BURST_LENGTH * field.edgeLengthMeters,
    along,
  );

  const core =
    Math.max(field.edgeCore * at.reachMeters, 0.02) * (1 + BURST_SWELL * burst);

  // Off the edge it trails away into the tip vortex's sheet
  const leaving = Math.exp(-past / (0.3 * field.edgeLengthMeters));

  const strength =
    at.growth *
    sideLoading(field, Math.sign(z) * at.spanMeters) *
    (1 - BURST_LOSS * burst) *
    leaving;
  const core2 = core * core;

  // Its vorticity is spread all through the rolled-up sheet, so the pressure
  // is back sooner than round a thin core
  const near = core2 / (r2 + core2);

  return (
    Math.min(field.edgeWell * strength * strength, EDGE_MOST_DEFICIT) *
    near *
    near
  );
};

/**
 * The leading-edge vortex's path at one point along it.
 * @param path The path
 * @param share How far along it, 0 to 1
 * @returns Where its core is, the surface under it, the local semispan and how
 *   strong it is there, over one that grows evenly
 * @example
 * ```tsx
 * import { edgeAt } from "@aeronautic/wing-vapor/physics";
 * import type { EdgePath } from "@aeronautic/wing-vapor/nodes";
 *
 * declare const path: EdgePath;
 *
 * const result = edgeAt(path, 0.5);
 *
 * console.log(result);
 * ```
 */
export const edgeAt = (
  path: EdgePath,
  share: number,
): {
  spanMeters: number;
  surfaceMeters: number;
  reachMeters: number;
  growth: number;
} => {
  const position = Math.min(Math.max(share, 0), 1) * (SHAPE_STATIONS - 1);
  const index = Math.min(Math.floor(position), SHAPE_STATIONS - 2);
  const shareValue = position - index;

  const lerp = (values: Float32Array) =>
    values[index] + (values[index + 1] - values[index]) * shareValue;

  return {
    spanMeters: lerp(path.spanMeters),
    surfaceMeters: lerp(path.surfaceMeters),
    reachMeters: lerp(path.reachMeters),
    growth: lerp(path.growth),
  };
};

/**
 * Where a wing's leading edge leaves the body, and how far aft it runs to the
 * tip.
 * @param shape The wing
 * @returns Both, metres
 * @internal
 */
export const edgeExtent = (
  shape: WingShape,
): { apexMeters: number; lengthMeters: number } => {
  const apexMeters = shapeStation(shape, shape.rootSpanMeters).leadingMeters;

  return {
    apexMeters,
    lengthMeters: Math.max(
      shape.leadingMeters[SHAPE_STATIONS - 1] - apexMeters,
      0,
    ),
  };
};

// The path is the shape's alone, and the shape changes far less often than
// the flight: worked out once per shape
const edgePaths = new WeakMap<
  WingShape,
  { apexMeters: number; lengthMeters: number; path: EdgePath }
>();

/**
 * `edgePath`, remembered per shape.
 * @param shape The wing
 * @param apexMeters Where the edge leaves the body
 * @param lengthMeters How far aft it runs
 * @returns The path
 * @internal
 */
export const cachedEdgePath = (
  shape: WingShape,
  apexMeters: number,
  lengthMeters: number,
): EdgePath => {
  const held = edgePaths.get(shape);

  if (held?.apexMeters === apexMeters && held.lengthMeters === lengthMeters) {
    return held.path;
  }

  const path = edgePath(shape, apexMeters, lengthMeters);

  edgePaths.set(shape, { apexMeters, lengthMeters, path });

  return path;
};

/**
 * How far out from the body the leading edge is, so far aft: walking out from
 * the root to the first station whose edge is that far back.
 */
const edgeReachAt = (shape: WingShape, x: number): number => {
  const { rootSpanMeters } = shape;

  for (let station = 1; station < SHAPE_STATIONS; station++) {
    const outer = stationSpan(shape, station);
    const back = shape.leadingMeters[station];

    if (outer <= rootSpanMeters || x > back) continue;

    const from = Math.max(stationSpan(shape, station - 1), rootSpanMeters);
    const front = shapeStation(shape, from).leadingMeters;
    const share =
      back > front ? clamped((x - front) / (back - front), 0, 1) : 0;

    return from + (outer - from) * share - rootSpanMeters;
  }

  return Math.max(shape.semispanMeters - rootSpanMeters, 1e-3);
};

/**
 * Lay the leading-edge vortex's path along a wing's leading edge.
 *
 * The core lies a set share of the way out to the edge, and scales with how
 * far out that is: a delta's flow is conical, a cranked edge's piecewise so.
 * @param shape The wing
 * @param apexMeters Where the edge leaves the body, how far aft
 * @param lengthMeters How far aft it runs to the tip
 * @returns The path
 * @example
 * ```tsx
 * import { edgePath } from "@aeronautic/wing-vapor/physics";
 * import type { WingShape } from "@aeronautic/wing-vapor/nodes";
 *
 * declare const shape: WingShape;
 *
 * const result = edgePath(shape, 2, 5);
 *
 * console.log(result);
 * ```
 */
export const edgePath = (
  shape: WingShape,
  apexMeters: number,
  lengthMeters: number,
): EdgePath => {
  const path: EdgePath = {
    spanMeters: new Float32Array(SHAPE_STATIONS),
    surfaceMeters: new Float32Array(SHAPE_STATIONS),
    reachMeters: new Float32Array(SHAPE_STATIONS),
    growth: new Float32Array(SHAPE_STATIONS).fill(1),
  };
  const out = Math.max(shape.semispanMeters - shape.rootSpanMeters, 1e-3);

  for (let index = 0; index < SHAPE_STATIONS; index++) {
    const share = index / (SHAPE_STATIONS - 1);
    const reach =
      lengthMeters > 1e-3
        ? edgeReachAt(shape, apexMeters + share * lengthMeters)
        : share * out;
    const span = shape.rootSpanMeters + LEADING_EDGE_VORTEX_SPAN * reach;
    const station = shapeStation(shape, span);

    path.spanMeters[index] = span;
    path.surfaceMeters[index] =
      station.midMeters +
      EDGE_SURFACE * station.thickness * station.chordMeters;
    path.reachMeters[index] = Math.max(reach, 0);
  }

  return path;
};
