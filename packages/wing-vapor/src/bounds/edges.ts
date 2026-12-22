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

/** Where the vortex runs over the +z wing, as one straight line */
const edgeLine = ({ field, path }: VaporGeometry): VaporState["edgeLine"] => {
  const points = Array.from({ length: SHAPE_STATIONS }, (_unused, index) => [
    field.edgeApexMeters + (index / TIP) * field.edgeLengthMeters,
    path.surfaceMeters[index] + field.edgeHeight * path.reachMeters[index],
    path.spanMeters[index],
  ]) as [number, number, number][];

  return {
    start: points[0],
    end: points[TIP],
    bendMeters: pathBend(points.flat(), 0, TIP),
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
  const steepest = Math.max(
    ...Array.from(path.reachMeters, (reach, index) =>
      index === 0
        ? 0
        : ((index / TIP) * edgeLengthMeters) / Math.max(reach, 1e-3),
    ),
  );
  const ratio = (edgeGradient * heaviest * steepest) / Math.max(edgeCore, 1e-3);

  if (needed >= 1 || vortexKelvin * ratio * ratio <= needed) return 0;

  const endCore = edgeCore * path.reachMeters[TIP];
  const circulation = edgeGradient * heaviest * edgeLengthMeters;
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
