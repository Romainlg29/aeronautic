import { sideLoading } from "../field/tipVortices";
import { pathBend } from "../trails";
import { BURST_SWELL, EDGE_MOST_DEFICIT } from "../vaporConstants";
import type { VaporBox, VaporGeometry, VaporState } from "../vaporTypes";
import { SHAPE_STATIONS } from "../wingShape";

const TIP = SHAPE_STATIONS - 1;

/** The thinnest a core is drawn, metres */
const LEAST_CORE = 0.02;

const NO_EDGE: VaporState["edgeLine"] = {
  start: [0, 0, 0],
  end: [0, 0, 0],
  bendMeters: 0,
};

/** The vortex's path, three numbers a point */
const points = new Float64Array(SHAPE_STATIONS * 3);

const pointAt = (index: number): [number, number, number] => [
  points[index * 3],
  points[index * 3 + 1],
  points[index * 3 + 2],
];

/** Where the vortex runs over the +z wing, as one straight line */
const edgeLine = ({ field, path }: VaporGeometry): VaporState["edgeLine"] => {
  for (let index = 0; index < SHAPE_STATIONS; index++) {
    const at = index * 3;

    points[at] = field.edgeApexMeters + (index / TIP) * field.edgeLengthMeters;
    points[at + 1] =
      path.surfaceMeters[index] + field.edgeHeight * path.reachMeters[index];
    points[at + 2] = path.spanMeters[index];
  }

  return {
    start: pointAt(0),
    end: pointAt(TIP),
    bendMeters: pathBend(points, 0, TIP),
  };
};

/** How far from a core of this size its well falls to what condenses */
const wellReach = (well: number, core: number, needed: number): number =>
  core * Math.sqrt(Math.max(Math.sqrt(well / needed) - 1, 0));

/** How wide the leading-edge vortex can fog, whole or burst, at its widest */
const edgeReach = ({ field, path }: VaporGeometry, needed: number): number => {
  const { edgeWell, edgeCore } = field;
  const heaviest = Math.max(
    sideLoading(field, field.semispanMeters),
    sideLoading(field, -field.semispanMeters),
  );
  let widest = 0;

  if (needed >= 1) return 0;

  for (let index = 1; index < SHAPE_STATIONS; index++) {
    const strength = heaviest * path.growth[index];
    const core = Math.max(edgeCore * path.reachMeters[index], LEAST_CORE);
    const swollen = core * (1 + BURST_SWELL);
    const whole = Math.min(edgeWell * strength ** 2, EDGE_MOST_DEFICIT);

    // The burst well is as wide or wider, and no deeper
    widest = Math.max(widest, wellReach(whole, swollen, needed));
  }

  return widest > 0 ? widest * 1.05 + 0.1 : 0;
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
  const bound = edgeReach(geometry, needed);

  if (bound === 0) return { boxes: [], line: NO_EDGE };

  field.edgeBoundMeters = bound;

  // Past the edge's end it runs on along the stream
  const trailing = field.edgeLengthMeters * 0.6;
  const top =
    Math.max(...path.surfaceMeters) +
    field.edgeHeight * path.reachMeters[TIP] +
    trailing * (field.sinAlpha / Math.max(field.cosAlpha, 0.1));

  return {
    line: edgeLine(geometry),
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
