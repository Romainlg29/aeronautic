import type { Vector2 } from "three";
import { filmRate } from "./filmRate";
import type { Gunfire } from "./Gunfire";
import { isNode, type FiringMuzzle } from "./shots";
import { laySmoke, thinSmoke } from "./smoke";
import { stopTracers } from "./stopTracers";

/** The longest a tab left behind is caught up with, seconds of fire */
const CATCH_UP_SECONDS = 0.25;

/**
 * What of the renderer the guns read
 * @internal
 */
export type Renderer = {
  info: { frame: number };
  toneMappingExposure?: number;
  getDrawingBufferSize: (target: Vector2) => Vector2;
};

/** Take what the shared flight says over the settings, if it changed. */
const readFlight = (gunfire: Gunfire) => {
  const { flight, _values: values } = gunfire;

  if (!flight || flight.version === gunfire._readVersion) return;

  gunfire._readVersion = flight.version;

  const {
    airspeedMetersPerSecond,
    angleOfAttackRadians,
    sideslipRadians,
    altitudeMeters,
  } = flight.values;

  values.airspeedMetersPerSecond = airspeedMetersPerSecond;
  values.angleOfAttackRadians = angleOfAttackRadians;
  values.sideslipRadians = sideslipRadians;

  if (values.altitudeMeters !== altitudeMeters) {
    values.altitudeMeters = altitudeMeters;
    gunfire._writeHaze();
  }
};

/**
 * Move the clock on, and the air back past the aircraft.
 * @hot
 */
const stepAir = (gunfire: Gunfire) => {
  const { _values: values, _velocity: velocity } = gunfire;
  const { angleOfAttackRadians: attack, sideslipRadians: slip } = values;

  gunfire._timer.step(gunfire.timeScale);
  gunfire._filmRate = filmRate(gunfire.timeScale, gunfire._filmRate);

  // Against the oncoming air, in the canonical frame: x aft, y up, z right
  velocity
    .set(
      -Math.cos(attack) * Math.cos(slip),
      -Math.sin(attack) * Math.cos(slip),
      -Math.sin(slip),
    )
    .transformDirection(gunfire._frame)
    .transformDirection(gunfire.group.matrixWorld)
    .multiplyScalar(Math.max(values.airspeedMetersPerSecond, 0));

  gunfire._origin.setFromMatrixPosition(gunfire.group.matrixWorld);
  gunfire._drift.addScaledVector(velocity, -gunfire._timer.deltaSeconds);
};

/** @hot */
const placeMuzzle = (gunfire: Gunfire, gun: FiringMuzzle) => {
  const { at, direction } = gun.muzzle;
  const { matrixWorld } = isNode(at) ? at : gunfire.group;

  if (isNode(at)) gun.position.setFromMatrixPosition(matrixWorld);
  else gun.position.fromArray(at).applyMatrix4(matrixWorld);

  gun.position.sub(gunfire._origin);

  // A model's muzzle node may be turned any way: with no direction given, the
  // gun fires where the aircraft points
  if (direction) gun.aim.fromArray(direction).transformDirection(matrixWorld);
  else {
    gun.aim
      .set(-1, 0, 0)
      .transformDirection(gunfire._frame)
      .transformDirection(gunfire.group.matrixWorld);
  }
};

/**
 * A normal deviate, by Box and Muller.
 * @hot
 */
const deviate = () =>
  Math.sqrt(-2 * Math.log(1 - Math.random())) *
  Math.cos(2 * Math.PI * Math.random());

/**
 * Let a tracer go.
 * @param gunfire Whose it is
 * @param gun The muzzle
 * @param firedSeconds When, on the guns' clock, within this frame
 * @hot
 */
const launchTracer = (
  gunfire: Gunfire,
  gun: FiringMuzzle,
  firedSeconds: number,
) => {
  const { _values: values, _velocity: velocity } = gunfire;
  const tracer = gunfire._tracers.take(gunfire._quality.tracers);
  const scatter = values.dispersionRadians;

  tracer.bornSeconds = firedSeconds;
  tracer.velocity
    .copy(gun.aim)
    .add(
      gunfire._scratch
        .set(deviate(), deviate(), deviate())
        .multiplyScalar(scatter),
    )
    .setLength(values.tracerSpeedMetersPerSecond)
    .add(velocity);

  // Where the muzzle was in the air then: the aircraft has flown on since
  tracer.from
    .copy(gun.position)
    .sub(gunfire._drift)
    .addScaledVector(velocity, firedSeconds - gunfire._timer.timeSeconds);
};

/**
 * How much of the frame a flash from `start` to `end` was lit.
 * @hot
 */
const litSeconds = (gunfire: Gunfire, start: number, end: number) =>
  Math.max(
    Math.min(end, gunfire._timer.timeSeconds) -
      Math.max(start, gunfire._timer.timeSeconds - gunfire._timer.deltaSeconds),
    0,
  );

/**
 * Fire the rounds that left a muzzle during the frame.
 * @param gunfire Whose it is
 * @param gun The muzzle
 * @hot
 */
const fireMuzzle = (gunfire: Gunfire, gun: FiringMuzzle) => {
  const { _values: values } = gunfire;
  const now = gunfire._timer.timeSeconds;
  const interval = 60 / Math.max(values.roundsPerMinute, 1);
  let lit = litSeconds(gunfire, -Infinity, gun.flashEndSeconds);

  gun.nextSeconds = Math.max(gun.nextSeconds, now - CATCH_UP_SECONDS);

  while (gun.rounds > 0 && gun.nextSeconds <= now) {
    const fired = gun.nextSeconds;
    const every = Math.floor(values.tracerEvery);

    gun.flashEndSeconds = fired + values.flashSeconds;
    lit += litSeconds(gunfire, fired, gun.flashEndSeconds);

    if (every > 0 && gun.fired % every === 0 && gunfire._quality.tracers > 0) {
      launchTracer(gunfire, gun, fired);
    }

    gun.fired++;
    gun.rounds--;
    gun.nextSeconds = fired + interval;
  }

  gun.flashShare =
    gunfire._timer.deltaSeconds > 0
      ? Math.min(lit / gunfire._timer.deltaSeconds, 1)
      : 0;
};

/** @hot */
const stepMuzzles = (gunfire: Gunfire) => {
  for (const gun of gunfire._guns) {
    placeMuzzle(gunfire, gun);
    fireMuzzle(gunfire, gun);

    if (gun.rounds > 0) laySmoke(gunfire, gun);
    else gun.smoke = null;
  }
};

/** @hot */
const dropBurntOut = (gunfire: Gunfire) => {
  const { _tracers: tracers, _values: values } = gunfire;
  const now = gunfire._timer.timeSeconds;

  for (let index = tracers.count - 1; index >= 0; index--) {
    if (now - tracers.items[index].bornSeconds > values.tracerSeconds) {
      tracers.release(index);
    }
  }
};

/**
 * The guns' clock and everything that follows it, once a frame however many
 * cameras and meshes draw them.
 * @param gunfire Whose it is
 * @param renderer The renderer
 * @hot
 * @internal
 */
export const step = (gunfire: Gunfire, renderer: Renderer) => {
  if (renderer.info.frame === gunfire._frameNumber) return;

  gunfire._frameNumber = renderer.info.frame;
  readFlight(gunfire);
  stepAir(gunfire);
  stepMuzzles(gunfire);
  stopTracers(gunfire);
  dropBurntOut(gunfire);
  thinSmoke(gunfire);

  // Nothing left in the air: start the drift again, keeping it small
  if (gunfire._tracers.count === 0 && gunfire._smoke.count === 0) {
    gunfire._drift.set(0, 0, 0);
  }

  gunfire._placeLights();
  gunfire._report();
};
