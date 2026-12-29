import {
  velocityThroughAir,
  attitudeBetween,
  flightSteps,
} from "@aeronautic/core";
import { clamped } from "./math";
import { Quaternion, Vector3 } from "three";
import { VORTEX_SPACING } from "./aerodynamics";

// Where the tip vortices are, laid in the air the aircraft flew through
// See docs/design/wing-vapor.md

// Points along each trail
/** @internal */
export const TRAIL_POINTS = 64;

// The most frames of history kept: seconds at any frame rate a trail lasts
const MAX_SAMPLES = 1024;

// A gap longer than this, a tab in the background, and the history starts
// again rather than drawing the gap as a straight line
const MAX_GAP_SECONDS = 2;

/**
 * Both trails' centrelines, in the aircraft's canonical frame now: x aft,
 * y up, z out along a wing. Point k is `k * spacingMeters` along the air from the
 * tip's trailing edge.
 * @internal
 */
export type TrailPaths = {
  /** Three floats a point. `positive` trails the tip at +z, `negative` the other */
  positive: Float32Array;
  negative: Float32Array;

  /** How far along the air one point is from the next */
  spacingMeters: number;
};

/**
 * The free stream's direction in the canonical frame.
 * @internal
 */
export type AirStream = {
  cosAlpha: number;
  sinAlpha: number;

  /** Its sideways component, from a sideslip */
  flowZ: number;
};

/**
 * One trail: its points, three floats each, and how far apart they are.
 * @internal
 */
export type Trail = { points: Float32Array; spacingMeters: number };

/**
 * How the trails are laid, the same for every point.
 * @internal
 */
export type TrailLayout = AirStream & {
  /** Where the tip's trailing edge is, and its height, in the canonical frame */
  tipX: number;
  tipY: number;
  semispanMeters: number;

  /**
   * How far the vortex sinks, per metre of air, and how long it takes to
   * roll up inboard
   */
  descent: number;
  rollupMeters: number;

  /** How long the trail is */
  lengthMeters: number;
};

/**
 * Where a vortex is, at a distance along the air from its tip, in the frame
 * the aircraft had when it shed it: sunk under its downwash and rolled
 * inboard towards π/4 of the span.
 * @param layout The layout
 * @param along Metres of air since it was shed
 * @param side +1 or -1, which tip
 * @param target Where to write it
 * @returns target
 */
const shedOffset = (
  layout: TrailLayout,
  along: number,
  side: number,
  target: Vector3,
): Vector3 => {
  const rolled = 1 - Math.exp(-along / Math.max(layout.rollupMeters, 1e-3));

  return target.set(
    layout.tipX,
    layout.tipY - along * layout.descent,
    side * layout.semispanMeters * (1 - (1 - VORTEX_SPACING) * rolled),
  );
};

/**
 * Trails for steady flight, with no history: straight back along the free
 * stream. What the field is drawn with before any frame has been flown, and
 * what a history comes to when the aircraft holds its attitude.
 * @param layout The layout
 * @returns The trails
 * @internal
 */
export const straightTrails = (layout: TrailLayout): TrailPaths => {
  const spacingMeters = layout.lengthMeters / (TRAIL_POINTS - 1);

  const lay = (side: number) => {
    const points = new Float32Array(TRAIL_POINTS * 3);
    const point = new Vector3();

    for (let index = 0; index < TRAIL_POINTS; index++) {
      const along = index * spacingMeters;

      shedOffset(layout, along, side, point);

      // The air the vortex was shed into has gone aft, along the stream
      point.x += along * layout.cosAlpha;
      point.y += along * layout.sinAlpha;
      point.z += along * layout.flowZ;
      point.toArray(points, index * 3);
    }

    return points;
  };

  return { positive: lay(1), negative: lay(-1), spacingMeters };
};

/**
 * One frame of the aircraft's flight through the air.
 */
type Sample = {
  /** Where it was in the air, metres, in world axes */
  position: Vector3;

  /** How its canonical frame was turned in the world */
  attitude: Quaternion;

  /** How far it had flown through the air, metres */
  flown: number;
};

/**
 * The aircraft's path through the air, frame by frame.
 * @internal
 */
export class TrailHistory {
  protected _samples: Sample[] = [];
  protected readonly _position = new Vector3();
  protected _flown = 0;

  /** Forget everything: the next frame starts a new trail */
  reset() {
    this._samples = [];
    this._flown = 0;
    this._position.set(0, 0, 0);
  }

  /**
   * Fly one frame.
   * @param deltaSeconds How long the frame was, in seconds
   * @param attitude How the canonical frame is turned in the world now
   * @param stream The air it flies through: how fast, and which way it comes
   * @param keepMeters How much air of trail to keep
   */
  advance(
    deltaSeconds: number,
    attitude: Quaternion,
    stream: AirStream & { speedMetersPerSecond: number },
    keepMeters: number,
  ) {
    const { speedMetersPerSecond } = stream;

    if (deltaSeconds > MAX_GAP_SECONDS) {
      this.reset();
    }

    const previous = this._samples.at(-1);
    const stepSeconds = Math.max(deltaSeconds, 0);
    const steps = previous ? flightSteps(stepSeconds) : 1;

    for (let step = 1; step <= steps; step++) {
      const turned = attitudeBetween(
        previous?.attitude,
        attitude,
        step / steps,
        scratchTurned,
      );

      const velocity = velocityThroughAir(stream, turned, scratchVector);

      this._position.addScaledVector(velocity, stepSeconds / steps);
      this._flown += (speedMetersPerSecond * stepSeconds) / steps;

      const last = this._samples.at(-1);

      // Nothing has moved: the last sample stands for this frame too
      if (last && this._flown - last.flown < 1e-6) {
        last.attitude.copy(turned);
        continue;
      }

      this._samples.push({
        position: this._position.clone(),
        attitude: turned.clone(),
        flown: this._flown,
      });
    }

    // Older than the trail is long, but one, so the end always has a sample
    // behind it to lay from
    while (
      this._samples.length > 2 &&
      (this._flown - this._samples[1].flown > keepMeters ||
        this._samples.length > MAX_SAMPLES)
    ) {
      this._samples.shift();
    }
  }

  /**
   * Lay both trails back along the history, in the canonical frame now.
   * Past what the history covers they carry on straight, along the free
   * stream of the oldest frame.
   * @param layout The layout
   * @returns The trails
   */
  paths(layout: TrailLayout): TrailPaths {
    const samples = this._samples;

    if (samples.length < 2) {
      return straightTrails(layout);
    }

    const now = samples.at(-1)!;
    const intoNow = scratchInverse.copy(now.attitude).invert();
    const spacingMeters = layout.lengthMeters / (TRAIL_POINTS - 1);

    const lay = (side: number) => {
      const points = new Float32Array(TRAIL_POINTS * 3);
      let older = samples.length - 1;

      for (let index = 0; index < TRAIL_POINTS; index++) {
        const along = index * spacingMeters;
        const flown = now.flown - along;

        // The two frames either side of when this air was passed through
        while (older > 0 && samples[older].flown > flown) {
          older--;
        }

        const before = samples[older];
        const after = samples[Math.min(older + 1, samples.length - 1)];

        const span = after.flown - before.flown;
        const share =
          span > 1e-6
            ? Math.min(Math.max((flown - before.flown) / span, 0), 1)
            : 0;

        const attitude = scratchAttitude.slerpQuaternions(
          before.attitude,
          after.attitude,
          share,
        );

        const where = scratchWhere.lerpVectors(
          before.position,
          after.position,
          share,
        );

        // Past the oldest frame: straight on, back along its flight path
        const beyond = Math.max(before.flown - flown, 0);

        if (beyond > 0) {
          where.addScaledVector(
            scratchVector
              .set(layout.cosAlpha, layout.sinAlpha, layout.flowZ)
              .applyQuaternion(before.attitude),
            beyond,
          );
        }

        // The vortex where the tip left it, in the air, then into the frame
        // the aircraft has now
        const point = shedOffset(layout, along, side, scratchPoint)
          .applyQuaternion(attitude)
          .add(where)
          .sub(now.position)
          .applyQuaternion(intoNow);

        point.toArray(points, index * 3);
      }

      return points;
    };

    return { positive: lay(1), negative: lay(-1), spacingMeters };
  }
}

/**
 * A point of a trail, between its points.
 * @param trail The trail
 * @param along How far along it, metres
 * @param target Where to write it
 * @returns target
 * @internal
 */
export const trailPoint = (
  { points, spacingMeters }: Trail,
  along: number,
  target: Vector3,
): Vector3 => {
  const position = clamped(
    along / Math.max(spacingMeters, 1e-6),
    0,
    TRAIL_POINTS - 1,
  );
  const index = Math.min(Math.floor(position), TRAIL_POINTS - 2);

  return target
    .fromArray(points, index * 3)
    .lerp(scratchNext.fromArray(points, index * 3 + 3), position - index);
};

/**
 * The nearest point of a trail to a point, as how far along the trail.
 *
 * Projected onto the straight trail first, then twice onto the trail's own
 * tangent: it bends slowly against the width it fogs. The shader does the
 * same.
 * @param trail The trail
 * @param stream Which way the stream runs
 * @param point The point
 * @returns How far along the trail, metres; negative is ahead of its start
 * @internal
 */
export const nearestAlong = (
  trail: Trail,
  stream: AirStream,
  point: Vector3,
): number => {
  const { points, spacingMeters } = trail;
  const lengthMeters = spacingMeters * (TRAIL_POINTS - 1);

  // Onto the free stream from the trail's start, the tip's trailing edge
  let along =
    (point.x - points[0]) * stream.cosAlpha +
    (point.y - points[1]) * stream.sinAlpha +
    (point.z - points[2]) * stream.flowZ;

  if (along < 0) return along;

  for (let step = 0; step < 2; step++) {
    const here = Math.min(along, lengthMeters);
    const at = trailPoint(trail, here, scratchA);
    const tangent = trailPoint(
      trail,
      Math.min(here + spacingMeters, lengthMeters),
      scratchB,
    ).sub(at);
    const length = tangent.length();

    if (length < 1e-6) break;

    along = Math.max(
      here + scratchPoint.subVectors(point, at).dot(tangent) / length,
      0,
    );
  }

  return along;
};

const scratchNext = new Vector3();
const scratchVector = new Vector3();
const scratchWhere = new Vector3();
const scratchPoint = new Vector3();
const scratchA = new Vector3();
const scratchB = new Vector3();
const scratchAttitude = new Quaternion();
const scratchTurned = new Quaternion();
const scratchInverse = new Quaternion();

/**
 * How far a stretch of a path bends off the straight line between its ends.
 * @param points The path's points, three numbers each
 * @param first The stretch's first point
 * @param last Its last
 * @returns The furthest any point of it is from the line, metres
 * @internal
 */
export const pathBend = (
  points: ArrayLike<number>,
  first: number,
  last: number,
): number => {
  const ax = points[first * 3];
  const ay = points[first * 3 + 1];
  const az = points[first * 3 + 2];
  const dx = (points[last * 3] ?? 0) - ax;
  const dy = (points[last * 3 + 1] ?? 0) - ay;
  const dz = (points[last * 3 + 2] ?? 0) - az;
  const length2 = Math.max(dx * dx + dy * dy + dz * dz, 1e-12);

  let furthest2 = 0;

  for (let index = first + 1; index < last; index++) {
    const px = points[index * 3] - ax;
    const py = points[index * 3 + 1] - ay;
    const pz = points[index * 3 + 2] - az;
    const share = Math.min(
      Math.max((px * dx + py * dy + pz * dz) / length2, 0),
      1,
    );

    furthest2 = Math.max(
      furthest2,
      (px - dx * share) ** 2 + (py - dy * share) ** 2 + (pz - dz * share) ** 2,
    );
  }

  return Math.sqrt(furthest2);
};
