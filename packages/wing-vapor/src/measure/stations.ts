import type { DepthView } from "@aeronautic/core";
import { SHAPE_STATIONS } from "../wingShape";
import { averageColumns, isBeside, readColumn, type Column } from "./columns";

/**
 * The outer wing the straight fits are made over, as shares of the semispan:
 * clear of the body inboard, and of whatever the tip carries outboard.
 * @internal
 */
export const OUTER_FROM = 0.5;
/** @internal */
const OUTER_TO = 0.92;

/**
 * A station the views caught.
 * @internal
 */
export type SeenColumn = { column: Column; spanMeters: number };

/**
 * The aircraft, column by column across its span.
 * @internal
 */
export type SeenStations = {
  columns: readonly (Column | null)[];
  semispanMeters: number;

  /** From one station to the next */
  stepMeters: number;

  /** A pixel's side */
  cellMeters: number;
};

// What is over or under the wing is a surface if it reaches this share of the
// semispan along it, and otherwise a flap's track or the lip of an intake
const LEAST_SPAN = 0.2;

/** How many stations on a second surface goes, one way */
const goesOn = (
  columns: readonly (Column | null)[],
  station: number,
  step: number,
): number => {
  let count = 0;
  let here = columns[station]?.second;

  for (;;) {
    const next = columns[station + (count + 1) * step]?.second;

    if (!here || !next || !isBeside(here, next)) return count;

    here = next;
    count++;
  }
};

/**
 * Read every station of the wing. Both wings, averaged: the field is
 * symmetric, and a model rarely quite is.
 * @param top The aircraft from above and below
 * @param semispanMeters How far out it reaches
 * @returns The stations
 * @internal
 */
export const readStations = (
  top: DepthView,
  semispanMeters: number,
): SeenStations => {
  const stepMeters = semispanMeters / (SHAPE_STATIONS - 1);
  const { cellMeters } = top;
  const read = (station: number, isFlat: boolean) => {
    // Half a pixel in from the tip, or the tip's own column reads empty
    const inside = Math.min(
      station * stepMeters,
      semispanMeters - cellMeters * 0.5,
    );

    return averageColumns(
      readColumn(top, inside, isFlat),
      readColumn(top, -inside, isFlat),
    );
  };
  const columns = Array.from({ length: SHAPE_STATIONS }, (_unused, station) =>
    read(station, false),
  );
  const isStray = (station: number) =>
    1 + goesOn(columns, station, 1) + goesOn(columns, station, -1) <
    LEAST_SPAN * SHAPE_STATIONS;

  return {
    columns: columns.map((column, station) =>
      column?.isLayered === true && isStray(station)
        ? read(station, true)
        : column,
    ),
    semispanMeters,
    stepMeters,
    cellMeters,
  };
};

/**
 * The stations the views caught between one and the outer wing's end.
 * @param stations The aircraft
 * @param from The first
 * @returns Those that were seen
 * @internal
 */
export const seenFrom = (
  { columns, stepMeters }: SeenStations,
  from: number,
): SeenColumn[] =>
  columns.flatMap((column, station) =>
    column && station >= from && station <= OUTER_TO * (SHAPE_STATIONS - 1)
      ? [{ column, spanMeters: station * stepMeters }]
      : [],
  );

/**
 * The outer wing, which is certainly wing: the rest is judged against it.
 * @param stations The aircraft
 * @returns Its stations
 * @internal
 */
export const outerWing = (stations: SeenStations): SeenColumn[] => {
  const outer = seenFrom(stations, OUTER_FROM * (SHAPE_STATIONS - 1));

  if (outer.length < 2) {
    throw new Error(
      "@aeronautic/wing-vapor: no wing in the capture. Check that `forward` " +
        "and `up` match the model, and that `filter` keeps its wings.",
    );
  }

  return outer;
};

/**
 * A column's chord, never under a pixel.
 * @param column The column
 * @param cellMeters A pixel's side
 * @returns Metres
 * @internal
 */
export const columnChord = (column: Column, cellMeters: number): number =>
  Math.max(column.trailing - column.leading, cellMeters);
