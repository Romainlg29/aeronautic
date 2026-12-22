import type { Vector3, Vector4 } from "three";
import { CONE_SHOCK_LEAN, type VaporState } from "./vapor-field";
import { path_bend, TRAIL_POINTS, type TrailPaths } from "./trails";
import type { VaporEffects } from "./types";

// What the march tests each ray against before it starts
//
// A straight tube round every part of the vapour that is long and thin: a
// vortex, or a stretch of one, as much wider as it bends, and the cone. The
// shader finds where a ray is in each, and marches only there. Everything
// about a tube that the ray does not change is worked out here, once a
// camera rather than once a pixel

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

/** Vectors a tube takes in the shader's array */
export const TUBE_VECTORS = 3;

/**
 * The most there can be: each side's two tips, forming and then trailing, the
 * edge vortices over the wing and past it, and the cone.
 */
export const MAX_TUBES = 2 * 2 * (1 + TRAIL_STRETCHES) + 2 * 2 + 1;

type Point = readonly [number, number, number];

/**
 * A straight tube, in the canonical frame.
 */
export type VaporTube = {
  from: Point;
  to: Point;
  radiusM: number;

  /** How far it runs past its ends */
  pastM: number;
};

/**
 * The tubes round one moment's vapour: the +z tips', the -z tips' and the
 * rest's.
 */
export type VaporTubes = {
  positive: VaporTube[];
  negative: VaporTube[];
  rest: VaporTube[];
};

/**
 * The tubes round a tip's vortex, forming along its chord and then trailing.
 * @param leading The tip's leading edge
 * @param chord_m Its chord
 * @param bound_m How far from its axis the vortex fogs
 * @param points Its trail
 * @returns The tubes
 */
const tip_tubes = (
  leading: Point,
  chord_m: number,
  bound_m: number,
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
      to: [x + chord_m, y, z],
      radiusM: bound_m,
      pastM: bound_m,
    },
  ];

  for (let stretch = 0; stretch < TRAIL_STRETCHES; stretch++) {
    const first = stretch * TRAIL_STRETCH_POINTS;
    const last = first + TRAIL_STRETCH_POINTS;
    const radius_m = bound_m + path_bend(points, first, last);

    tubes.push({
      from: point(first),
      to: point(last),
      radiusM: radius_m,
      pastM: radius_m,
    });
  }

  return tubes;
};

/**
 * The tubes round everything long and thin that can fog.
 * @param state The vapour, now
 * @param effects Which parts are drawn
 * @returns The tubes
 */
export const vapor_tubes = (
  { field, trails, secondTrails: second_trails, edgeLine: edge }: VaporState,
  effects: VaporEffects,
): VaporTubes => {
  const tubes: VaporTubes = { positive: [], negative: [], rest: [] };

  if (effects.tipVortices && field.tipBoundM > 0) {
    for (const side of ["positive", "negative"] as const) {
      const z = side === "positive" ? field.semispanM : -field.semispanM;

      tubes[side].push(
        ...tip_tubes(
          [field.tipLeadingM, field.tipHeightM, z],
          field.tipChordM,
          field.tipBoundM,
          trails[side],
        ),
      );
    }
  }

  if (effects.tipVortices && field.secondBoundM > 0) {
    for (const side of ["positive", "negative"] as const) {
      const z =
        side === "positive" ? field.secondSemispanM : -field.secondSemispanM;

      tubes[side].push(
        ...tip_tubes(
          [field.secondTipLeadingM, field.secondTipHeightM, z],
          field.secondTipChordM,
          field.secondBoundM,
          second_trails[side],
        ),
      );
    }
  }

  if (effects.leadingEdgeVortices && field.edgeBoundM > 0) {
    // Past the edge's end it runs on along the stream
    const run_on = field.edgeLengthM * EDGE_RUN_ON;
    const rise = (run_on * field.sinAlpha) / Math.max(field.cosAlpha, 0.1);

    for (const side of [1, -1]) {
      const start: Point = [edge.start[0], edge.start[1], edge.start[2] * side];
      const end: Point = [edge.end[0], edge.end[1], edge.end[2] * side];
      const radius_m = field.edgeBoundM + edge.bendM;

      tubes.rest.push(
        { from: start, to: end, radiusM: radius_m, pastM: radius_m },
        {
          from: end,
          to: [end[0] + run_on, end[1] + rise, end[2]],
          radiusM: field.edgeBoundM,
          pastM: field.edgeBoundM,
        },
      );
    }
  }

  if (effects.cone && field.coneBoundM > 0) {
    // The shock leans back, so its furthest is at the tube's wall
    const shock_x =
      (field.coneShock + field.coneShockWidth + 0.02) * field.bodyLengthM +
      field.coneBoundM * CONE_SHOCK_LEAN -
      field.noseM;

    tubes.rest.push({
      from: [-field.noseM, field.bodyHeightM, 0],
      to: [shock_x, field.bodyHeightM, 0],
      radiusM: field.coneBoundM,
      pastM: 0,
    });
  }

  return tubes;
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
 */
export const write_tube = (
  { from, to, radiusM: radius_m, pastM: past_m }: VaporTube,
  camera: Pick<Vector3, "x" | "y" | "z">,
  target: Vector4[],
  offset: number,
) => {
  const run = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const length_m = Math.max(Math.hypot(run[0], run[1], run[2]), 1e-4);
  const [ax, ay, az] = run.map((component) => component / length_m);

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
    ox * ox + oy * oy + oz * oz - radius_m * radius_m,
  );
  target[offset + 2].set(-past_m, length_m + past_m, 0, 0);
};
