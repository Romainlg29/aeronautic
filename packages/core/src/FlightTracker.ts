import { Matrix4, Quaternion, Vector3, type Object3D } from "three";
import { canonicalFrame } from "./capture";
import type { FlightInput, FlightTrackOptions } from "./flightTypes";
import { STANDARD_GRAVITY } from "./gravity";
import { SteadyVelocity } from "./SteadyVelocity";

/**
 * How long the tracked acceleration and rates take to follow the object: the
 * differences of a steady velocity are still noisy
 */
const ACCELERATION_RESPONSE_SECONDS = 0.15;
const RATE_RESPONSE_SECONDS = 0.08;

/**
 * Frames further apart than this are a tab coming back from the background,
 * not a flight: tracking starts over rather than see a jump
 */
const MAX_TRACK_DELTA_SECONDS = 0.25;

/** A jump faster than this is a cut or a moved origin, not flight */
const FASTEST_METERS_PER_SECOND = 2500;

const FORWARD = [0, 0, -1] as const;
const UP = [0, 1, 0] as const;

const position = new Vector3();
const rotation = new Quaternion();
const scale = new Vector3();
const change = new Vector3();
const turned = new Vector3();
const turn = new Quaternion();
const basis = new Matrix4();
const aft = new Vector3();
const up = new Vector3();
const left = new Vector3();

/**
 * How far a value eased over so long goes in a frame.
 * @hot
 */
const easing = (deltaSeconds: number, responseSeconds: number): number =>
  1 - Math.exp(-deltaSeconds / responseSeconds);

/**
 * Works a flight out from how an object moves.
 * @internal
 */
export class FlightTracker {
  /** What was last worked out, written in place */
  readonly input: Partial<FlightInput> = {
    airspeedMetersPerSecond: 0,
    angleOfAttackRadians: 0,
    sideslipRadians: 0,
    loadFactor: 1,
    rollRateRadiansPerSecond: 0,
    pitchRateRadiansPerSecond: 0,
    yawRateRadiansPerSecond: 0,
    altitudeMeters: undefined,
  };

  protected _isWatching = false;
  protected readonly _steady = new SteadyVelocity(FASTEST_METERS_PER_SECOND);
  protected readonly _lastRotation = new Quaternion();
  protected readonly _velocity = new Vector3();
  protected readonly _lastVelocity = new Vector3();
  protected readonly _acceleration = new Vector3();
  protected readonly _rates = new Vector3();

  // The object's frame, its inverse, and the forward and up it was made for,
  // NaN until the first look
  protected readonly _frame = new Matrix4();
  protected readonly _frameInverse = new Matrix4();
  protected readonly _frameFor = new Float64Array(6).fill(Number.NaN);

  /** Forget what it saw: the next look only starts watching */
  reset() {
    this._isWatching = false;
  }

  /**
   * Look at an object once a frame.
   * @param object What flies: its world transform, in metres
   * @param deltaSeconds How long since the last look
   * @param options Which way it faces, sea level, and the wind
   * @returns Whether `input` was worked out: not on the first look, or after
   *   a long gap
   * @hot
   */
  read(
    object: Object3D,
    deltaSeconds: number,
    options: FlightTrackOptions,
  ): boolean {
    object.updateWorldMatrix(true, false);
    object.matrixWorld.decompose(position, rotation, scale);
    this.readFrame(options);

    if (
      !this._isWatching ||
      !(deltaSeconds > 0) ||
      deltaSeconds > MAX_TRACK_DELTA_SECONDS
    ) {
      this.start();

      return false;
    }

    this.readMotion(deltaSeconds, options.windMetersPerSecond);
    this.readRates(deltaSeconds);
    this.write(options);

    return true;
  }

  /**
   * Compared by value, so arrays written inline do not rebuild it.
   * @hot
   */
  protected readFrame(options: FlightTrackOptions) {
    const forward = options.forward ?? FORWARD;
    const upward = options.up ?? UP;
    const held = this._frameFor;
    let hasChanged = false;

    for (let axis = 0; axis < 3; axis++) {
      hasChanged ||=
        held[axis] !== forward[axis] || held[axis + 3] !== upward[axis];
      held[axis] = forward[axis];
      held[axis + 3] = upward[axis];
    }

    if (!hasChanged) return;

    this._frame.copy(canonicalFrame(options)).setPosition(0, 0, 0);
    this._frameInverse.copy(this._frame).transpose();
  }

  /** @hot */
  protected start() {
    this._isWatching = true;
    this._steady.reset();
    this._steady.read(position, 0);
    this._lastRotation.copy(rotation);
    this._velocity.set(0, 0, 0);
    this._lastVelocity.set(0, 0, 0);
    this._acceleration.set(0, 0, 0);
    this._rates.set(0, 0, 0);
  }

  /**
   * Its velocity through the air, steady though physics steps apart from the
   * frames, and how that changes.
   * @hot
   */
  protected readMotion(
    deltaSeconds: number,
    wind: FlightTrackOptions["windMetersPerSecond"],
  ) {
    const isFirst = !this._steady.isKnown;

    this._velocity.copy(this._steady.read(position, deltaSeconds));

    if (wind) {
      this._velocity.x -= wind[0];
      this._velocity.y -= wind[1];
      this._velocity.z -= wind[2];
    }

    // It was going already when it was first seen, and did not leap to it
    if (isFirst) this._lastVelocity.copy(this._velocity);

    change
      .subVectors(this._velocity, this._lastVelocity)
      .divideScalar(deltaSeconds);
    this._acceleration.lerp(
      change,
      easing(deltaSeconds, ACCELERATION_RESPONSE_SECONDS),
    );
    this._lastVelocity.copy(this._velocity);
  }

  /**
   * The turn since the last frame, in the object's own frame, then in the
   * airframe's.
   * @hot
   */
  protected readRates(deltaSeconds: number) {
    turn.copy(this._lastRotation).invert().multiply(rotation);

    const sign = turn.w < 0 ? -1 : 1;
    const cosine = Math.min(turn.w * sign, 1);
    const sine = Math.sqrt(Math.max(1 - cosine * cosine, 0));

    turned.set(0, 0, 0);

    if (sine > 1e-9) {
      turned
        .set(turn.x * sign, turn.y * sign, turn.z * sign)
        .transformDirection(this._frameInverse)
        .multiplyScalar((2 * Math.acos(cosine)) / deltaSeconds);
    }

    this._rates.lerp(turned, easing(deltaSeconds, RATE_RESPONSE_SECONDS));
    this._lastRotation.copy(rotation);
  }

  /**
   * Read the flight off the motion, along the airframe's axes in the world.
   * @hot
   */
  protected write({ worldUp = UP, seaLevelY }: FlightTrackOptions) {
    const { input, _velocity: velocity, _rates: rates } = this;
    const speed = velocity.length();
    const isMoving = speed > 1e-3;

    basis.makeRotationFromQuaternion(rotation).multiply(this._frame);
    basis.extractBasis(aft, up, left);

    input.airspeedMetersPerSecond = speed;
    input.angleOfAttackRadians = isMoving
      ? Math.atan2(-velocity.dot(up), -velocity.dot(aft))
      : 0;
    input.sideslipRadians = isMoving
      ? Math.asin(Math.min(Math.max(-velocity.dot(left) / speed, -1), 1))
      : 0;

    // Gravity felt as an acceleration upward, plus the one the path makes
    change.fromArray(worldUp).multiplyScalar(STANDARD_GRAVITY);
    change.add(this._acceleration);
    input.loadFactor = change.dot(up) / STANDARD_GRAVITY;

    // About aft, up and left: right wing down is a turn about forward, nose
    // up about right, nose right about down
    input.rollRateRadiansPerSecond = -rates.x;
    input.pitchRateRadiansPerSecond = -rates.z;
    input.yawRateRadiansPerSecond = -rates.y;
    input.altitudeMeters =
      seaLevelY === undefined ? undefined : position.y - seaLevelY;
  }
}
