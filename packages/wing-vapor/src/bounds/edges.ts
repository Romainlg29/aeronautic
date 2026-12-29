import { sideLoading } from "../field/tipVortices";
import { pathBend } from "../trails";
import { BURST_SWELL } from "../vaporConstants";
import type { VaporBox, VaporGeometry, VaporState } from "../vaporTypes";
import { SHAPE_STATIONS } from "../wingShape";

const TIP = SHAPE_STATIONS - 1;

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

/**
 * How wide the leading-edge vortex can fog: from the deepest well anywhere
 * along the unburst core. Conical flow holds it constant; a cranked edge does
 * not.
 */
const edgeReach = ({ field, path }: VaporGeometry, needed: number): number => {
  const { edgeGradient, edgeLengthMeters, edgeCore, vortexKelvin } = field;
  const heaviest = Math.max(
    sideLoading(field, field.semispanMeters),
    sideLoading(field, -field.semispanMeters),
  );
  let steepest = 0;
  let strongest = 0;

  for (let index = 1; index < SHAPE_STATIONS; index++) {
    const strength = path.growth[index] * (index / TIP);
    const reach = Math.max(path.reachMeters[index], 1e-3);

    strongest = Math.max(strongest, strength);
    steepest = Math.max(steepest, (strength * edgeLengthMeters) / reach);
  }

  const ratio = (edgeGradient * heaviest * steepest) / Math.max(edgeCore, 1e-3);

  if (needed >= 1 || vortexKelvin * ratio * ratio <= needed) return 0;

  const endCore = edgeCore * path.reachMeters[TIP];
  const circulation = edgeGradient * heaviest * edgeLengthMeters * strongest;
  const widest = Math.sqrt(
    Math.max(
      (vortexKelvin * circulation * circulation) / needed - endCore * endCore,
      0,
    ),
  );

  return Math.max(widest, (1 + BURST_SWELL) * endCore) * 1.15 + 0.1;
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
