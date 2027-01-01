import { sideLoading } from "../field/tipVortices";
import { smoothstep } from "../math";
import { pathBend } from "../trails";
import {
  BURST_LENGTH,
  BURST_LOSS,
  BURST_SWELL,
  EDGE_MOST_DEFICIT,
} from "../vaporConstants";
import {
  EDGE_STRETCHES,
  type EdgeStretch,
  type VaporBox,
  type VaporGeometry,
  type VaporState,
} from "../vaporTypes";
import { SHAPE_STATIONS } from "@aeronautic/core";

const TIP = SHAPE_STATIONS - 1;

/** The thinnest a core is drawn, metres */
const LEAST_CORE = 0.02;

const NO_EDGE: VaporState["edgeLine"] = {
  stretches: [],
  runOnMeters: 0,
  runOnRadiusMeters: 0,
};

/**
 * How far past the edge it is ever drawn, and how far its strength takes to
 * fall by e, as shares of the edge's length.
 */
const LONGEST_RUN_ON = 0.6;
const RUN_ON_FADE = 0.3;

const STRETCH_STATIONS = TIP / EDGE_STRETCHES;

/** The vortex's path, three numbers a point */
const points = new Float64Array(SHAPE_STATIONS * 3);

const pointAt = (index: number): [number, number, number] => [
  points[index * 3],
  points[index * 3 + 1],
  points[index * 3 + 2],
];

/** Where the vortex runs over the +z wing, as a few straight lines */
const edgeLine = (
  geometry: VaporGeometry,
  needed: number,
  past: ReturnType<typeof runOn>,
): VaporState["edgeLine"] => {
  const { field, path } = geometry;
  const stretches: EdgeStretch[] = [];

  for (let index = 0; index < SHAPE_STATIONS; index++) {
    const at = index * 3;

    points[at] = field.edgeApexMeters + (index / TIP) * field.edgeLengthMeters;
    points[at + 1] =
      path.surfaceMeters[index] + field.edgeHeight * path.reachMeters[index];
    points[at + 2] = path.spanMeters[index];
  }

  for (let stretch = 0; stretch < EDGE_STRETCHES; stretch++) {
    const first = stretch * STRETCH_STATIONS;
    const last = first + STRETCH_STATIONS;
    const reach = edgeReach(geometry, needed, [first, last]);

    if (reach === 0) continue;

    stretches.push({
      from: pointAt(first),
      to: pointAt(last),
      radiusMeters: reach + pathBend(points, first, last),
    });
  }

  return { stretches, ...past };
};

/** How far from a core of this size its well falls to what condenses */
const wellReach = (well: number, core: number, needed: number): number =>
  core *
  Math.sqrt(
    Math.max(Math.sqrt(Math.min(well, EDGE_MOST_DEFICIT) / needed) - 1, 0),
  );

/** The heavier side's well at a station, uncapped, and its core's width */
const stationWell = (
  { field, path }: VaporGeometry,
  index: number,
): { well: number; core: number } => {
  const { edgeBurstMeters, edgeLengthMeters } = field;
  const burst = smoothstep(
    edgeBurstMeters,
    edgeBurstMeters + BURST_LENGTH * edgeLengthMeters,
    (index / TIP) * edgeLengthMeters,
  );
  const heaviest = Math.max(
    sideLoading(field, field.semispanMeters),
    sideLoading(field, -field.semispanMeters),
  );
  const strength = heaviest * path.growth[index] * (1 - BURST_LOSS * burst);

  return {
    well: field.edgeWell * strength ** 2,
    core:
      Math.max(field.edgeCore * path.reachMeters[index], LEAST_CORE) *
      (1 + BURST_SWELL * burst),
  };
};

/** How wide a tube to draw round what fogs so far out */
const roundedUp = (reach: number): number =>
  reach > 0 ? reach * 1.05 + 0.1 : 0;

/** How far past the edge's end it still fogs, and how wide it is there */
const runOn = (geometry: VaporGeometry, needed: number) => {
  const { field, path } = geometry;
  const { well } = stationWell(geometry, TIP);

  // It may burst only here, and swell while its well is as deep
  const core =
    Math.max(field.edgeCore * path.reachMeters[TIP], LEAST_CORE) *
    (1 + BURST_SWELL);

  // The well goes as the strength's square, so it fades twice as fast
  const fading = (RUN_ON_FADE / 2) * Math.log(Math.max(well / needed, 1));

  return {
    runOnMeters: field.edgeLengthMeters * Math.min(fading, LONGEST_RUN_ON),
    runOnRadiusMeters: roundedUp(wellReach(well, core, needed)),
  };
};

/** How wide it can fog, whole or burst, at its widest between two stations */
const edgeReach = (
  geometry: VaporGeometry,
  needed: number,
  [first, last]: readonly [number, number],
): number => {
  let widest = 0;

  for (let index = first; index <= last; index++) {
    const { well, core } = stationWell(geometry, index);

    widest = Math.max(widest, wellReach(well, core, needed));
  }

  return roundedUp(widest);
};

/**
 * Bound the leading-edge vortices.
 * @param geometry The field, whose edge bound is written
 * @param needed The deficit that condenses
 * @param wingLowMeters How low the wing's surface comes
 * @returns A box round them if they can fog, and the line they run along
 * @internal
 */
export const boundEdges = (
  geometry: VaporGeometry,
  needed: number,
  wingLowMeters: number,
): { boxes: VaporBox[]; line: VaporState["edgeLine"] } => {
  const { field, path } = geometry;

  if (needed >= 1) return { boxes: [], line: NO_EDGE };

  const past = runOn(geometry, needed);
  const bound = Math.max(
    edgeReach(geometry, needed, [0, TIP]),
    past.runOnRadiusMeters,
  );

  if (bound === 0) return { boxes: [], line: NO_EDGE };

  field.edgeBoundMeters = bound;

  // Past the edge's end it runs on along the stream
  const trailing = past.runOnMeters;
  const top =
    Math.max(...path.surfaceMeters) +
    field.edgeHeight * path.reachMeters[TIP] +
    trailing * (field.sinAlpha / Math.max(field.cosAlpha, 0.1));

  return {
    line: edgeLine(geometry, needed, past),
    boxes: [
      {
        min: [
          field.edgeApexMeters - bound,
          wingLowMeters - bound,
          -field.semispanMeters - bound,
        ],
        max: [
          field.edgeApexMeters + field.edgeLengthMeters + trailing + bound,
          top + bound,
          field.semispanMeters + bound,
        ],
      },
    ],
  };
};
