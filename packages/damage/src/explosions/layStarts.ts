import { canonicalFrame, type CapturedShape } from "@aeronautic/core";
import { Matrix4, Vector3 } from "three";
import { randomShare } from "../random";
import type { ExplodedAircraft } from "./explosionsOptions";

/** Places the pieces start from. Past that many, two share one. */
const STARTS = 32;

/** Random numbers a place may draw, past the particles' own. */
const FIRST_DRAW = 40_000;
const DRAWS = 3;

/** One piece in three comes off the body, the others off the wings. */
const BODY_EVERY = 3;

/** The fireball's reach over the aircraft's longest side, by eye. */
const REACH = 0.7;

const between = (table: Float32Array, along: number) =>
  table[Math.round(along * (table.length - 1))];

const placeOnWing = (
  { shape }: CapturedShape,
  side: number,
  across: number,
  along: number,
) => {
  const { rootSpanMeters, semispanMeters } = shape;
  const span = rootSpanMeters + (semispanMeters - rootSpanMeters) * across;
  const share = span / semispanMeters;

  return new Vector3(
    between(shape.leadingMeters, share) +
      between(shape.chordMeters, share) * along,
    between(shape.midMeters, share),
    span * side,
  );
};

const placeOnBody = (
  { airframe, body }: CapturedShape,
  along: number,
  around: number,
) => {
  const bottom = between(body.bottomMeters, along);

  return new Vector3(
    -airframe.noseMeters + along * airframe.fuselageLengthMeters,
    bottom + (between(body.topMeters, along) - bottom) * around,
    0,
  );
};

/** The captured shape's frame to the world. */
const worldOf = ({ object, capture }: ExplodedAircraft) => {
  object.updateWorldMatrix(true, false);

  return new Matrix4().multiplyMatrices(
    object.matrixWorld,
    canonicalFrame(capture.frame),
  );
};

/**
 * How far the fireball of an aircraft reaches.
 * @param aircraft What blows up
 * @returns The reach, metres
 * @internal
 */
export const aircraftReach = ({ object, capture }: ExplodedAircraft) => {
  const { min, max } = capture;
  const size = Math.max(max[0] - min[0], max[2] - min[2]);

  object.updateWorldMatrix(true, false);

  return size * REACH * object.matrixWorld.getMaxScaleOnAxis();
};

/**
 * The middle of an aircraft.
 * @param aircraft What blows up
 * @returns Its place in the world, metres
 * @internal
 */
export const aircraftMiddle = (aircraft: ExplodedAircraft) => {
  const { min, max } = aircraft.capture;

  return new Vector3()
    .fromArray(min)
    .add(new Vector3().fromArray(max))
    .multiplyScalar(0.5)
    .applyMatrix4(worldOf(aircraft));
};

/**
 * Where the pieces of an aircraft are as it blows up: along both wings and
 * its body.
 * @param aircraft What blows up
 * @param middle The explosion's, in the world
 * @param seed The explosion's
 * @returns Three numbers for each piece, from the middle, world axes, metres
 * @internal
 */
export const layStarts = (
  aircraft: ExplodedAircraft,
  middle: Vector3,
  seed: number,
): Float32Array => {
  const { capture } = aircraft;
  const toWorld = worldOf(aircraft);
  const starts = new Float32Array(STARTS * 3);

  for (let piece = 0; piece < STARTS; piece++) {
    const draw = (which: number) =>
      randomShare(seed, FIRST_DRAW + piece * DRAWS + which);
    const place =
      piece % BODY_EVERY === BODY_EVERY - 1
        ? placeOnBody(capture, 0.08 + 0.84 * draw(0), draw(1))
        : placeOnWing(
            capture,
            piece % BODY_EVERY === 0 ? 1 : -1,
            0.15 + 0.85 * draw(0),
            0.2 + 0.6 * draw(1),
          );

    place
      .applyMatrix4(toWorld)
      .sub(middle)
      .toArray(starts, piece * 3);
  }

  return starts;
};
