import { placeRigid } from "@aeronautic/core";
import { Object3D, Vector3 } from "three";
import { SHAPE_STATIONS } from "../wingShape";
import type { SeaSpray } from "./SeaSpray";
import { SPRAY } from "./SprayPool";

// The aircraft followed over the sea, and the puffs its wake leaves there
// See docs/design/wing-vapor.md, "The spray a low pass lifts"

/** Slower than this it is parked, or taxiing */
const LEAST_SPEED_METERS_PER_SECOND = 15;

/** A frame longer than this is a pause: nothing is lifted through it */
const LONGEST_FRAME_SECONDS = 0.25;

/** What of the wash a puff leaves with: along the water, and up off it */
const ACROSS_SHARE = 0.35;
const RISE_SHARE = 0.2;

/** How wide a puff starts, against how high the wing is, and its bounds */
const WIDTH_SHARE = 0.2;
const NARROWEST_METERS = 0.4;
const WIDEST_METERS = 1.5;

const TIP = SHAPE_STATIONS - 1;

const airframe = new Object3D();
const now = new Vector3();
const moved = new Vector3();
const right = new Vector3();
const foot = new Vector3();

/** @hot */
const readSea = ({ _sea: sea, _values: values }: SeaSpray) => {
  if (values.sea) sea.copy(values.sea);
  else {
    sea.normal.set(0, 1, 0);
    sea.constant = -values.seaY;
  }
};

/** From none to twice the mean, as gusts lift it. @hot */
const gust = () => 2 * Math.random();

/**
 * Leave one puff on the water, part of the way along this frame's path.
 * @hot
 */
const leavePuff = (spray: SeaSpray, share: number, massKilograms: number) => {
  const { _wash: wash, _pool: pool, _drift: drift, _timer: timer } = spray;
  const { numbers } = pool;
  const lane = wash.laneAt(Math.random());
  const across = wash.firstMeters + (lane + Math.random()) * wash.laneMeters;
  const wind = wash.winds[lane];
  const width = Math.min(
    Math.max(WIDTH_SHARE * wash.lowestMeters, NARROWEST_METERS),
    WIDEST_METERS,
  );
  const slot = pool.take();

  foot
    .copy(spray._last)
    .addScaledVector(moved, share)
    .addScaledVector(right, across);
  foot.addScaledVector(spray._sea.normal, -spray._sea.distanceToPoint(foot));

  numbers[slot + SPRAY.x] = foot.x - drift.x;
  numbers[slot + SPRAY.y] = foot.y - drift.y;
  numbers[slot + SPRAY.z] = foot.z - drift.z;
  numbers[slot + SPRAY.bornSeconds] =
    timer.timeSeconds - (1 - share) * timer.deltaSeconds;
  numbers[slot + SPRAY.massKilograms] = massKilograms * gust();
  numbers[slot + SPRAY.sigmaMeters] = width * (0.7 + 0.6 * Math.random());
  numbers[slot + SPRAY.acrossMetersPerSecond] = ACROSS_SHARE * wind * gust();
  numbers[slot + SPRAY.riseMetersPerSecond] =
    RISE_SHARE * Math.abs(wind) * gust();
  numbers[slot + SPRAY.rightX] = right.x;
  numbers[slot + SPRAY.rightY] = right.y;
  numbers[slot + SPRAY.rightZ] = right.z;
  numbers[slot + SPRAY.seed] = Math.random();
};

/** Leave the puffs due along what was flown this frame. @hot */
const leavePuffs = (spray: SeaSpray) => {
  const { _wash: wash, _quality: quality, _values: values } = spray;
  const flown = moved.length();

  spray._owedMeters += flown;

  const due = Math.min(
    Math.floor(spray._owedMeters / quality.spacingMeters),
    spray._pool.capacity,
  );

  spray._owedMeters %= quality.spacingMeters;

  const mass =
    wash.liftedKilogramsPerMeterSecond *
    values.washSeconds *
    quality.spacingMeters;

  for (let puff = 0; puff < due; puff++) {
    leavePuff(spray, (puff + Math.random()) / due, mass);
  }
};

/**
 * Follow the wing over the sea, once a frame.
 * @param spray Whose it is
 * @returns Whether it lifted anything
 * @hot
 */
const followWing = (spray: SeaSpray): boolean => {
  const { vapor, _wash: wash, _sea: sea } = spray;
  const { deltaSeconds } = spray._timer;
  const { shape } = vapor.state;

  placeRigid(airframe, vapor.object, vapor._frame);

  // Where the wake leaves the tips, on the aircraft's middle
  now
    .set(shape.leadingMeters[TIP] + shape.chordMeters[TIP], 0, 0)
    .applyMatrix4(airframe.matrixWorld);
  moved.subVectors(now, spray._last);

  const velocity = spray._velocity.read(now, deltaSeconds);
  const speed = velocity.length();

  right.crossVectors(velocity, sea.normal);

  const isFlying =
    spray._velocity.isKnown &&
    speed > LEAST_SPEED_METERS_PER_SECOND &&
    deltaSeconds < LONGEST_FRAME_SECONDS &&
    right.lengthSq() > 1e-3 * speed * speed;

  if (!isFlying || !spray._values.isOverWater) return false;

  right.normalize();
  wash.follow(vapor.state, airframe.matrixWorld, sea, right);
  wash.blow(vapor.state, spray._values);

  if (!(wash.liftedKilogramsPerMeterSecond > 0)) return false;

  leavePuffs(spray);

  return true;
};

/**
 * Go on by a frame, however many cameras draw it.
 * @param spray Whose it is
 * @param frame The renderer's count of frames
 * @hot
 * @internal
 */
export const stepSpray = (spray: SeaSpray, frame: number) => {
  if (frame === spray._frameNumber) return;

  spray._frameNumber = frame;
  readSea(spray);

  const { windMetersPerSecond: wind } = spray._values;
  const delta = spray._timer.step(spray.timeScale);

  spray._drift.x += wind[0] * delta;
  spray._drift.y += wind[1] * delta;
  spray._drift.z += wind[2] * delta;

  // Nothing moves in no time, and a speed cannot be told
  if (!(delta > 0)) return;

  const isLifting = followWing(spray);

  spray._last.copy(now);
  spray._report(isLifting);
};
