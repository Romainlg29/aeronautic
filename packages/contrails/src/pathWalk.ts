import { wakeDescent } from "@aeronautic/core";
import { Quaternion, Vector3 } from "three";
import type { TrailFlight } from "./history";
import type { LaidTrails } from "./laidTrails";
import {
  captureTime,
  exhaustCore,
  exhaustOffset,
  unwrappedShare,
} from "./wake";

// Thousands of points a frame: what a stretch of the path shares is worked
// out once for it, and turns are kept as nine plain numbers, row by row

/** Past this cosine between two attitudes three's slerp mixes them evenly */
const SLERP_MIN_DOT = 0.9995;

/**
 * One instant of the aircraft's flight through the air.
 * @internal
 */
export type Sample = {
  /** Seconds, on the history's own clock */
  time: number;

  /** Where it was in the air, metres, in world axes */
  position: Vector3;

  /** How its canonical frame was turned in the world */
  attitude: Quaternion;

  /** Its flight, which the exhaust it left keeps */
  flight: TrailFlight;
};

type Engines = readonly (readonly [number, number, number])[];

const createSample = (): Sample => ({
  time: 0,
  position: new Vector3(),
  attitude: new Quaternion(),
  flight: null as unknown as TrailFlight,
});

/** The stretch of path being walked, between two samples */
const stretch = {
  /** Which sample it starts at, or -1 */
  index: -1,
  before: createSample(),
  after: createSample(),
  spanSeconds: 0,

  /** Whether the attitude is the same all along it */
  isSteady: false,

  /** The turn over it, as three's slerp has it: the angle and its sine */
  angle: 0,
  sine: 0,
};

/** Where the walk is */
const walk = {
  now: createSample(),

  /** How far along the stretch, 0 to 1 */
  share: 0,

  /** The flight whose wake was last read, and how long that lasts */
  flight: null as TrailFlight | null,
  wakeSeconds: 0,
};

const intoNow = new Quaternion();
const attitudeThen = new Quaternion();
const attitudeEnd = new Quaternion();
const where = new Vector3();

/** World to the frame the aircraft has now */
const worldToNow = new Float64Array(9);

/** The frame it had then to the one it has now */
const thenToNow = new Float64Array(9);

const offset: [number, number, number] = [0, 0, 0];

/** @hot */
const writeTurn = (turn: Readonly<Quaternion>, target: Float64Array) => {
  const { x, y, z } = turn;
  const real = turn.w;

  target[0] = 1 - 2 * (y * y + z * z);
  target[1] = 2 * (x * y - z * real);
  target[2] = 2 * (x * z + y * real);
  target[3] = 2 * (x * y + z * real);
  target[4] = 1 - 2 * (x * x + z * z);
  target[5] = 2 * (y * z - x * real);
  target[6] = 2 * (x * z - y * real);
  target[7] = 2 * (y * z + x * real);
  target[8] = 1 - 2 * (x * x + y * y);
};

/** One row of a turn times a vector. @hot */
const turned = (
  turn: Float64Array,
  row: number,
  vector: Readonly<Vector3>,
): number =>
  turn[row] * vector.x + turn[row + 1] * vector.y + turn[row + 2] * vector.z;

/** @hot */
const enterStretch = (samples: readonly Sample[], index: number) => {
  const before = samples[index];
  const after = samples[Math.min(index + 1, samples.length - 1)];
  const start = before.attitude;
  const cosine = start.dot(after.attitude);
  const sign = cosine < 0 ? -1 : 1;

  attitudeEnd.set(
    after.attitude.x * sign,
    after.attitude.y * sign,
    after.attitude.z * sign,
    after.attitude.w * sign,
  );
  stretch.index = index;
  stretch.before = before;
  stretch.after = after;
  stretch.spanSeconds = after.time - before.time;
  stretch.isSteady = start.equals(attitudeEnd);
  stretch.angle = cosine * sign < SLERP_MIN_DOT ? Math.acos(cosine * sign) : 0;
  stretch.sine = Math.sin(stretch.angle);
};

/**
 * How the aircraft was turned, some way along the stretch, in `thenToNow`.
 * @hot
 */
const turnThen = () => {
  attitudeThen.copy(stretch.before.attitude);

  if (!stretch.isSteady) {
    let from = 1 - walk.share;
    let to = walk.share;

    if (stretch.angle > 0) {
      from = Math.sin(from * stretch.angle) / stretch.sine;
      to = Math.sin(to * stretch.angle) / stretch.sine;
    }

    attitudeThen
      .set(
        attitudeThen.x * from + attitudeEnd.x * to,
        attitudeThen.y * from + attitudeEnd.y * to,
        attitudeThen.z * from + attitudeEnd.z * to,
        attitudeThen.w * from + attitudeEnd.w * to,
      )
      .normalize();
  }

  writeTurn(attitudeThen.premultiply(intoNow), thenToNow);
};

/**
 * Each engine's part in the wake it flew in: the vortex core its exhaust is
 * drawn to, and how fast.
 * @hot
 */
const readWake = (
  flight: TrailFlight,
  engines: Engines,
  target: LaidTrails,
) => {
  walk.flight = flight;
  walk.wakeSeconds = flight.wake.lifetimeSeconds;

  for (let engine = 0; engine < engines.length; engine++) {
    const z = engines[engine][2];
    const core = exhaustCore(flight.wake, z);

    target._cores[engine] = core;
    target._settles[engine] = captureTime(flight.wake, Math.abs(z - core));
  }
};

/**
 * Where the aircraft was, in the frame it has now, and which way its trail
 * runs back from there. Past the oldest sample it flew straight.
 * @param index Which point
 * @param time When, on the history's clock
 * @param target Where to write the way back
 * @hot
 */
const placeAircraft = (index: number, time: number, target: LaidTrails) => {
  const { back } = target;
  const flight = walk.flight!;
  const { cosAlpha, sinAlpha, flowZ, speedMetersPerSecond } = flight;
  const beyond = Math.max(stretch.before.time - time, 0) * speedMetersPerSecond;

  where
    .lerpVectors(stretch.before.position, stretch.after.position, walk.share)
    .sub(walk.now.position);

  const x = turned(worldToNow, 0, where);
  const y = turned(worldToNow, 3, where);
  const z = turned(worldToNow, 6, where);

  // Back along the stream it was flown against, then
  where.set(cosAlpha, sinAlpha, flowZ);

  const at = index * 3;

  back[at] = turned(thenToNow, 0, where);
  back[at + 1] = turned(thenToNow, 3, where);
  back[at + 2] = turned(thenToNow, 6, where);
  where.set(
    x + back[at] * beyond,
    y + back[at + 1] * beyond,
    z + back[at + 2] * beyond,
  );
  target.fuelPerMeterKilograms[index] = flight.fuelPerMeterKilograms;
  target.speedMetersPerSecond[index] = speedMetersPerSecond;
};

/**
 * The exhaust where each engine left it, carried by the wake it was left in,
 * as `exhaustOffset` has it, then into the frame now.
 * @param engines The exhausts' positions
 * @param index Which point
 * @param age Its age
 * @param target Where to write them
 * @hot
 */
const placeExhausts = (
  engines: Engines,
  index: number,
  age: number,
  target: LaidTrails,
) => {
  const at = index * 3;
  const sunk = wakeDescent(walk.flight!.wake, age);
  const wrappedSeconds = Math.min(Math.max(age, 0), walk.wakeSeconds);
  let settle = Number.NaN;
  let left = 0;

  for (let engine = 0; engine < engines.length; engine++) {
    const x = engines[engine][0];
    const y = engines[engine][1];
    const z = engines[engine][2];
    const core = target._cores[engine];
    const centre = target.centres[engine];

    // A pair of engines, as far out on each side, settles alike
    if (target._settles[engine] !== settle) {
      settle = target._settles[engine];
      left = unwrappedShare(settle, wrappedSeconds);
    }

    const high = y - sunk;
    const out = core + (z - core) * left;

    for (let axis = 0; axis < 3; axis++) {
      const row = axis * 3;

      centre[at + axis] =
        thenToNow[row] * x +
        thenToNow[row + 1] * high +
        thenToNow[row + 2] * out +
        where.getComponent(axis);
    }
  }
};

/**
 * Lay trails back along the path flown, in the canonical frame now.
 * @param samples The path, oldest first: one at least
 * @param engines The exhausts' positions in the canonical frame
 * @param ages The ages to lay points at, youngest first
 * @param target Where to write them
 * @hot
 * @internal
 */
export const layAlongPath = (
  samples: readonly Sample[],
  engines: Engines,
  ages: Float64Array,
  target: LaidTrails,
) => {
  let older = samples.length - 1;

  walk.now = samples[older];
  walk.flight = null;
  stretch.index = -1;
  intoNow.copy(walk.now.attitude).invert();
  writeTurn(intoNow, worldToNow);

  for (let index = 0; index < ages.length; index++) {
    const time = walk.now.time - ages[index];

    // The two samples either side of when this exhaust was left
    while (older > 0 && samples[older].time > time) older--;

    const hasEntered = older !== stretch.index;

    if (hasEntered) enterStretch(samples, older);

    const { before, after, spanSeconds } = stretch;

    walk.share =
      spanSeconds > 1e-9
        ? Math.min(Math.max((time - before.time) / spanSeconds, 0), 1)
        : 0;

    // Held level, the whole stretch has one attitude
    if (hasEntered || !stretch.isSteady) turnThen();

    const flight = walk.share < 0.5 ? before.flight : after.flight;

    if (flight !== walk.flight) readWake(flight, engines, target);

    placeAircraft(index, time, target);
    placeExhausts(engines, index, ages[index], target);
  }
};

/**
 * Lay trails straight back along the stream, for an aircraft flying steadily
 * with no path behind it yet.
 * @param flight How it flies
 * @param engines The exhausts' positions in the canonical frame
 * @param ages The ages to lay points at
 * @param target Where to write them
 * @internal
 */
export const laySteady = (
  flight: TrailFlight,
  engines: Engines,
  ages: Float64Array,
  target: LaidTrails,
) => {
  const { cosAlpha, sinAlpha, flowZ, speedMetersPerSecond } = flight;

  for (let index = 0; index < ages.length; index++) {
    const at = index * 3;
    const flown = ages[index] * speedMetersPerSecond;

    for (let engine = 0; engine < engines.length; engine++) {
      const centre = target.centres[engine];

      exhaustOffset(flight.wake, engines[engine], ages[index], offset);
      centre[at] = offset[0] + flown * cosAlpha;
      centre[at + 1] = offset[1] + flown * sinAlpha;
      centre[at + 2] = offset[2] + flown * flowZ;
    }

    target.back[at] = cosAlpha;
    target.back[at + 1] = sinAlpha;
    target.back[at + 2] = flowZ;
    target.fuelPerMeterKilograms[index] = flight.fuelPerMeterKilograms;
    target.speedMetersPerSecond[index] = speedMetersPerSecond;
  }
};
