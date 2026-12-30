import { SHAPE_STATIONS } from "../wingShape";
import {
  BODY_LEAP,
  BODY_THICKNESS,
  RESUME_CHORD,
  RESUME_LEAP,
  type Column,
} from "./columns";
import { POD_STATIONS, median } from "./fitting";
import {
  OUTER_FROM,
  columnChord,
  outerWing,
  type SeenStations,
} from "./stations";

/** What a station is judged against: the outer wing's thickness */
type WingLike = { stations: SeenStations; thickness: number };

const thicknessRatio = (column: Column, cellMeters: number): number =>
  column.thickness / columnChord(column, cellMeters);

/**
 * Whether a station breaks from the wing outboard of it: far thicker than the
 * outer wing, or its leading edge leaping forward to the nose. A crank bends
 * the edge; only a body breaks it.
 */
const isBreak = (
  { stations, thickness }: WingLike,
  column: Column,
  outboard: Column | null,
): boolean =>
  thicknessRatio(column, stations.cellMeters) > BODY_THICKNESS * thickness ||
  (outboard !== null &&
    (outboard.leading - column.leading) / stations.stepMeters > BODY_LEAP);

/**
 * Whether the wing resumes at a station inboard of a break: as thin, as long
 * and where its leading edge would have been. A tailplane seen past the
 * body's side is none of those.
 */
const isWingAgain = (
  { stations, thickness }: WingLike,
  column: Column,
  outboard: Column,
  apart: number,
): boolean => {
  const { cellMeters, stepMeters } = stations;

  return (
    thicknessRatio(column, cellMeters) <= BODY_THICKNESS * thickness &&
    Math.abs(outboard.leading - column.leading) <=
      RESUME_LEAP * stepMeters * apart &&
    Math.abs(
      Math.log(
        columnChord(column, cellMeters) / columnChord(outboard, cellMeters),
      ),
    ) < RESUME_CHORD
  );
};

/**
 * Where the wing carries on inboard of a nacelle, as it never does inboard
 * of the body.
 */
const resumesAt = (
  wing: WingLike,
  station: number,
  outboard: Column | null,
): number | null => {
  if (!outboard) return null;

  const furthest = Math.max(station - 2 * POD_STATIONS, 0);

  for (let inboard = station - 1; inboard >= furthest; inboard--) {
    const column = wing.stations.columns[inboard];

    if (column && isWingAgain(wing, column, outboard, station - inboard)) {
      return inboard;
    }
  }

  return null;
};

/**
 * Find where the wing meets the body: in from the outer wing, until a station
 * stops looking like wing. Not from the tip, whose own sections are odd,
 * small and thick for their chord.
 * @param stations The aircraft
 * @returns The first station that is wing
 * @internal
 */
export const findRoot = (stations: SeenStations): number => {
  const wing: WingLike = {
    stations,
    thickness: median(
      outerWing(stations).map(({ column }) =>
        thicknessRatio(column, stations.cellMeters),
      ),
    ),
  };
  let station = Math.floor(OUTER_FROM * (SHAPE_STATIONS - 1));
  let outboard: Column | null = null;

  while (station >= 0) {
    const column = stations.columns[station];

    if (!column || !isBreak(wing, column, outboard)) {
      outboard = column ?? outboard;
      station--;
      continue;
    }

    const resumed = resumesAt(wing, station, outboard);

    if (resumed === null) return Math.min(station + 1, SHAPE_STATIONS - 2);

    station = resumed;
  }

  return 0;
};
