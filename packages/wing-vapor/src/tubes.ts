import type { Vector3, Vector4 } from "three";
import { CONE_SHOCK_LEAN } from "./vaporConstants";
import { type VaporState } from "./vaporTypes";
import { pathBend, TRAIL_POINTS, type TrailPaths } from "./trails";
import type { VaporEffects } from "./types";

// What the march tests each ray against before it starts
// See docs/design/wing-vapor.md

/**
 * How many straight stretches a tip's trail is bounded by, and how many of
 * its points apart they start.
 */
const TRAIL_STRETCHES = 3;
const TRAIL_STRETCH_POINTS = (TRAIL_POINTS - 1) / TRAIL_STRETCHES;

/**
 * How far past the edge a leading-edge vortex fogs, as a share of the edge's
 * length, as the field has it.
 */
const EDGE_RUN_ON = 0.6;

/**
 * Vectors a tube takes in the shader's array
 * @internal
 */
export const TUBE_VECTORS = 3;

/**
 * The most there can be: each side's two tips, forming and then trailing, the
 * edge vortices over the wing and past it, and the cone.
 * @internal
 */
export const MAX_TUBES = 2 * 2 * (1 + TRAIL_STRETCHES) + 2 * 2 + 1;

type Point = readonly [number, number, number];

/**
 * A straight tube, in the canonical frame.
 * @internal
 */
export type VaporTube = {
  from: Point;
  to: Point;
  radiusMeters: number;

  /** How far it runs past its ends */
  pastMeters: number;
};

/**
 * The tubes round one moment's vapour: the +z tips', the -z tips' and the
 * rest's.
 * @internal
 */
export type VaporTubes = {
  positive: VaporTube[];
  negative: VaporTube[];
  rest: VaporTube[];
};

/**
 * The tubes round a tip's vortex, forming along its chord and then trailing.
 * @param leading The tip's leading edge
 * @param chordMeters Its chord
 * @param boundMeters How far from its axis the vortex fogs
 * @param points Its trail
 * @returns The tubes
 */
const tipTubes = (
  leading: Point,
  chordMeters: number,
  boundMeters: number,
  points: TrailPaths["positive"],
): VaporTube[] => {
  const point = (index: number): Point => [
    points[index * 3],
    points[index * 3 + 1],
    points[index * 3 + 2],
  ];
  const [x, y, z] = leading;
  const tubes: VaporTube[] = [
    {
      from: leading,
      to: [x + chordMeters, y, z],
      radiusMeters: boundMeters,
      pastMeters: boundMeters,
    },
  ];

  for (let stretch = 0; stretch < TRAIL_STRETCHES; stretch++) {
    const first = stretch * TRAIL_STRETCH_POINTS;
    const last = first + TRAIL_STRETCH_POINTS;
    const radiusMeters = boundMeters + pathBend(points, first, last);

    tubes.push({
      from: point(first),
      to: point(last),
      radiusMeters,
      pastMeters: radiusMeters,
    });
  }

  return tubes;
};

type Side = "positive" | "negative";

/** One surface's tips: where the +z one's leading edge is, and its trails */
type Tips = {
  leading: Point;
  chordMeters: number;
  boundMeters: number;
  trails: TrailPaths;
};

const bothTips = ({ field, trails, secondTrails }: VaporState): Tips[] => [
  {
    leading: [
      field.tipLeadingMeters,
      field.tipHeightMeters,
      field.semispanMeters,
    ],
    chordMeters: field.tipChordMeters,
    boundMeters: field.tipBoundMeters,
    trails,
  },
  {
    leading: [
      field.secondTipLeadingMeters,
      field.secondTipHeightMeters,
      field.secondSemispanMeters,
    ],
    chordMeters: field.secondTipChordMeters,
    boundMeters: field.secondBoundMeters,
    trails: secondTrails,
  },
];

/** Every surface's tubes on one side */
const sideTubes = (state: VaporState, side: Side): VaporTube[] =>
  bothTips(state)
    .filter((tips) => tips.boundMeters > 0)
    .flatMap(({ leading: [x, y, z], chordMeters, boundMeters, trails }) =>
      tipTubes(
        [x, y, side === "positive" ? z : -z],
        chordMeters,
        boundMeters,
        trails[side],
      ),
    );

/** Along both leading edges, and past their ends along the stream */
const edgeTubes = ({ field, edgeLine }: VaporState): VaporTube[] => {
  const runOn = field.edgeLengthMeters * EDGE_RUN_ON;
  const rise = (runOn * field.sinAlpha) / Math.max(field.cosAlpha, 0.1);
  const radiusMeters = field.edgeBoundMeters + edgeLine.bendMeters;
  const [startX, startY, startZ] = edgeLine.start;
  const [endX, endY, endZ] = edgeLine.end;

  return [1, -1].flatMap((side) => {
    const end: Point = [endX, endY, endZ * side];

    return [
      {
        from: [startX, startY, startZ * side],
        to: end,
        radiusMeters,
        pastMeters: radiusMeters,
      },
      {
        from: end,
        to: [endX + runOn, endY + rise, endZ * side],
        radiusMeters: field.edgeBoundMeters,
        pastMeters: field.edgeBoundMeters,
      },
    ];
  });
};

/** The shock leans back, so its furthest is at the tube's wall */
const coneTube = ({ field }: VaporState): VaporTube => ({
  from: [-field.noseMeters, field.bodyHeightMeters, 0],
  to: [
    (field.coneShock + field.coneShockWidth + 0.02) * field.bodyLengthMeters +
      field.coneBoundMeters * CONE_SHOCK_LEAN -
      field.noseMeters,
    field.bodyHeightMeters,
    0,
  ],
  radiusMeters: field.coneBoundMeters,
  pastMeters: 0,
});

/**
 * The tubes round everything long and thin that can fog.
 * @param state The vapour, now
 * @param effects Which parts are drawn
 * @returns The tubes
 * @internal
 */
export const vaporTubes = (
  state: VaporState,
  effects: VaporEffects,
): VaporTubes => {
  const { edgeBoundMeters, coneBoundMeters } = state.field;
  const hasEdges = effects.leadingEdgeVortices && edgeBoundMeters > 0;
  const hasCone = effects.cone && coneBoundMeters > 0;

  return {
    positive: effects.tipVortices ? sideTubes(state, "positive") : [],
    negative: effects.tipVortices ? sideTubes(state, "negative") : [],
    rest: [
      ...(hasEdges ? edgeTubes(state) : []),
      ...(hasCone ? [coneTube(state)] : []),
    ],
  };
};

/**
 * Write a tube as a ray from the camera is tested against it: its axis and
 * how far along it the camera is; the way to the camera from the nearest
 * point of its line, and that distance squared less the radius's; then how
 * far along it starts and ends.
 * @param tube The tube
 * @param camera The camera, in the canonical frame
 * @param target The shader's vectors
 * @param offset Which of them is the tube's first
 * @internal
 */
export const writeTube = (
  { from, to, radiusMeters, pastMeters }: VaporTube,
  camera: Pick<Vector3, "x" | "y" | "z">,
  target: Vector4[],
  offset: number,
) => {
  const run = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const lengthMeters = Math.max(Math.hypot(run[0], run[1], run[2]), 1e-4);
  const [ax, ay, az] = run.map((component) => component / lengthMeters);

  const sx = camera.x - from[0];
  const sy = camera.y - from[1];
  const sz = camera.z - from[2];
  const along = sx * ax + sy * ay + sz * az;
  const ox = sx - ax * along;
  const oy = sy - ay * along;
  const oz = sz - az * along;

  target[offset].set(ax, ay, az, along);
  target[offset + 1].set(
    ox,
    oy,
    oz,
    ox * ox + oy * oy + oz * oz - radiusMeters * radiusMeters,
  );
  target[offset + 2].set(-pastMeters, lengthMeters + pastMeters, 0, 0);
};
