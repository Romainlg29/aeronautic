import { SHAPE_STATIONS, type WingShape } from "../wingShape";
import { ROOT_THICKNESS } from "./columns";
import { fitLine, median, smoothTable, withoutPods } from "./fitting";
import {
  columnChord,
  outerWing,
  seenFrom,
  type SeenColumn,
  type SeenStations,
} from "./stations";

/**
 * The straight wing that fits, its lines read at the centreline.
 * @internal
 */
export type TrapezoidFit = {
  /** Its leading edge, and how it runs aft with span */
  apexMeters: number;
  tanSweep: number;

  /** Its trailing edge */
  trailingMeters: number;
  trailingSlope: number;

  /** Its mid-plane */
  heightMeters: number;
  tanDihedral: number;
  thickness: number;
};

/**
 * Cut nacelles and pods off the edges they jut from.
 * @param stations The aircraft
 * @param rootStation Where the wing starts
 * @returns The same, its edges clean
 * @internal
 */
export const cutPods = (
  stations: SeenStations,
  rootStation: number,
): SeenStations => {
  const { columns } = stations;
  const edge = (side: "leading" | "trailing", juts: -1 | 1) =>
    withoutPods(
      columns.map((column) => column?.[side] ?? NaN),
      rootStation,
      juts,
    );
  const leading = edge("leading", -1);
  const trailing = edge("trailing", 1);

  return {
    ...stations,
    columns: columns.map((column, station) =>
      column && station >= rootStation
        ? {
            ...column,
            leading: leading[station],
            trailing: trailing[station],
          }
        : column,
    ),
  };
};

const fitEdge = (
  seen: readonly SeenColumn[],
  side: "leading" | "trailing" | "mid",
) =>
  fitLine(
    seen.map(({ spanMeters }) => spanMeters),
    seen.map(({ column }) => column[side]),
  );

/**
 * Fit straight lines to the wing. The edges over the outer wing alone: a
 * crank or a strake inboard is the table's to keep, and a blended body's aft
 * end often runs on to the tail.
 * @param stations The aircraft, its pods cut
 * @param rootStation Where the wing starts
 * @returns The fit
 * @internal
 */
export const fitTrapezoid = (
  stations: SeenStations,
  rootStation: number,
): TrapezoidFit => {
  const outer = outerWing(stations);
  const wing = seenFrom(stations, rootStation);
  const [apexMeters, tanSweep] = fitEdge(outer, "leading");
  const [trailingMeters, trailingSlope] = fitEdge(outer, "trailing");
  const [heightMeters, tanDihedral] = fitEdge(wing, "mid");

  return {
    apexMeters,
    tanSweep,
    trailingMeters,
    trailingSlope,
    heightMeters,
    tanDihedral,
    thickness: median(
      wing.map(
        ({ column }) =>
          column.thickness / columnChord(column, stations.cellMeters),
      ),
    ),
  };
};

/**
 * The wing as a table: what was seen outboard of the root, and the fitted
 * wing through the body or past what the views caught.
 * @param stations The aircraft, its pods cut
 * @param fit The straight wing
 * @param rootStation Where the wing starts
 * @returns The table, smoothed, its loading not worked out
 * @internal
 */
export const wingTable = (
  stations: SeenStations,
  fit: TrapezoidFit,
  rootStation: number,
): WingShape => {
  const { columns, semispanMeters, stepMeters, cellMeters } = stations;
  const shape: WingShape = {
    semispanMeters,
    rootSpanMeters: rootStation * stepMeters,
    leadingMeters: new Float32Array(SHAPE_STATIONS),
    chordMeters: new Float32Array(SHAPE_STATIONS),
    midMeters: new Float32Array(SHAPE_STATIONS),
    thickness: new Float32Array(SHAPE_STATIONS),
    loading: new Float32Array(SHAPE_STATIONS),
  };

  for (const [station, column] of columns.entries()) {
    const span = station * stepMeters;
    const isSeen = column !== null && station >= rootStation;
    const leading = isSeen
      ? column.leading
      : fit.apexMeters + fit.tanSweep * span;
    const trailing = isSeen
      ? column.trailing
      : fit.trailingMeters + fit.trailingSlope * span;
    const chord = Math.max(trailing - leading, cellMeters);

    shape.leadingMeters[station] = leading;
    shape.chordMeters[station] = chord;
    shape.midMeters[station] = isSeen
      ? column.mid
      : fit.heightMeters + fit.tanDihedral * span;
    shape.thickness[station] = isSeen
      ? Math.min(column.thickness / chord, ROOT_THICKNESS * fit.thickness)
      : fit.thickness;
  }

  smoothTable(shape, rootStation);

  return shape;
};
