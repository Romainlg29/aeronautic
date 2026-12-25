import { SteadyVelocity } from "@aeronautic/core";
import { Vector3, type Object3D, type Plane } from "three";
import { wheelInertia, type Slide } from "./spinUp";
import type { Tire } from "./types";

/** A frame longer than this, or a jump faster, is not a tire rolling. */
const LONGEST_FRAME_SECONDS = 0.25;
const FASTEST_METERS_PER_SECOND = 400;

/** Closer to the ground than this it touches: a parked aircraft's jitter */
const TOUCH_METERS = 0.01;

/**
 * How long a wheel spins on in the air before it has lost most of its speed, to
 * its bearings and the air. An estimate
 */
const COASTING_SECONDS = 30;

const RADIUS_METERS = 0.38;
const WIDTH_METERS = 0.25;
const PRESSURE_PASCALS = 1.4e6;
const LOAD_NEWTONS = 60e3;

/** The slowest physics steps: a jump between two is not a cut */
const SLOWEST_STEP_SECONDS = 1 / 30;

const axle = new Vector3();
const over = new Vector3();

/**
 * One tire followed over the ground: whether it touches, how fast it goes, and
 * how fast its wheel turns.
 * @internal
 */
export class TireTrack {
  readonly tire: Tire;

  /** Under the axle on the ground, in the world: now, and a frame ago */
  readonly contact = new Vector3();
  readonly before = new Vector3();

  /**
   * Which way it goes over the ground, unit length, and how fast: kept over
   * the frames between two steps of the app's physics
   */
  readonly heading = new Vector3(0, 0, -1);
  speedMetersPerSecond = 0;

  /** How far it went this frame, which between two steps is nowhere */
  movedMeters = 0;

  isOnGround = false;

  /** Whether it came down during this frame */
  hasTouchedDown = false;

  /** The share of this frame it spent in the air before touching */
  airborneShare = 0;

  /** The tread's speed, the wheel's turning times its radius */
  treadMetersPerSecond = 0;

  /** Whether its wheel has kept up with the runway since it touched */
  isSpunUp = false;
  readonly slide: Slide = {
    treadKilograms: 1,
    dragNewtons: 0,
    slipMetersPerSecond: 0,
    slidJoules: 0,
  };

  // What it has still to leave: how far since its last puffs, and the smoke
  // made since
  smokeMeters = 0;
  smokeSquareMeters = 0;
  sprayMeters = 0;

  protected _heightMeters = 0;

  protected _isSeen = false;
  protected readonly _velocity = new SteadyVelocity(FASTEST_METERS_PER_SECOND);

  constructor(tire: Tire) {
    this.tire = tire;
  }

  get radiusMeters() {
    return this.tire.radiusMeters ?? RADIUS_METERS;
  }

  get widthMeters() {
    return this.tire.widthMeters ?? WIDTH_METERS;
  }

  get pressurePascals() {
    return this.tire.pressurePascals ?? PRESSURE_PASCALS;
  }

  get loadNewtons() {
    return this.tire.loadNewtons ?? LOAD_NEWTONS;
  }

  /** The wheel's inertia felt at the tread, I / r², kilograms */
  get treadKilograms() {
    const inertia =
      this.tire.momentOfInertiaKilogramSquareMeters ??
      wheelInertia(this.radiusMeters, this.widthMeters);

    return inertia / (this.radiusMeters * this.radiusMeters);
  }

  /** Start over: the next frame only looks where it is */
  reset() {
    this._isSeen = false;
    this._velocity.reset();
    this.isOnGround = false;
    this.isSpunUp = false;
    this.hasTouchedDown = false;
    this.speedMetersPerSecond = 0;
    this.movedMeters = 0;
    this.treadMetersPerSecond = 0;
    this.smokeMeters = 0;
    this.smokeSquareMeters = 0;
    this.sprayMeters = 0;
  }

  /**
   * Follow it for a frame.
   * @param group What a mount's position is in the frame of
   * @param ground The runway
   * @param deltaSeconds The frame's length
   * @hot
   */
  follow(group: Object3D, ground: Plane, deltaSeconds: number) {
    const lastHeight = this._heightMeters;
    const wasOnGround = this.isOnGround;

    this.before.copy(this.contact);
    this.place(group, ground);
    this.hasTouchedDown = false;
    this.airborneShare = 0;
    this.measure(ground, deltaSeconds);
    this.isOnGround = this.touches();

    // First seen on the ground, it was rolling already
    if (!this._isSeen) {
      this._isSeen = true;
      this.isSpunUp = this.isOnGround;

      return;
    }

    if (!this.isOnGround) {
      this.isSpunUp = false;
      this.treadMetersPerSecond *= Math.exp(-deltaSeconds / COASTING_SECONDS);
    } else if (!wasOnGround) {
      this.hasTouchedDown = true;
      this.airborneShare = this.shareBefore(lastHeight);
    }
  }

  /** @hot */
  protected place(group: Object3D, ground: Plane) {
    const { at } = this.tire;

    if ("isObject3D" in at) axle.setFromMatrixPosition(at.matrixWorld);
    else axle.set(at[0], at[1], at[2]).applyMatrix4(group.matrixWorld);

    this._heightMeters = ground.distanceToPoint(axle) - this.radiusMeters;

    // On the ground plane, unless the app has ground of its own to say it is on
    const down =
      this.tire.isOnGround === undefined
        ? this._heightMeters + this.radiusMeters
        : this.radiusMeters;

    this.contact.copy(axle).addScaledVector(ground.normal, -down);
  }

  /** @hot */
  protected touches() {
    return this.tire.isOnGround ?? this._heightMeters <= TOUCH_METERS;
  }

  /**
   * How far and how fast it went, over the ground.
   * @hot
   */
  protected measure({ normal }: Plane, deltaSeconds: number) {
    over.subVectors(this.contact, this.before).projectOnPlane(normal);
    this.movedMeters = this._isSeen ? over.length() : 0;

    const farthest =
      FASTEST_METERS_PER_SECOND * Math.max(deltaSeconds, SLOWEST_STEP_SECONDS);

    if (deltaSeconds > LONGEST_FRAME_SECONDS || this.movedMeters > farthest) {
      this.reset();
    }

    over
      .copy(this._velocity.read(this.contact, deltaSeconds))
      .projectOnPlane(normal);
    this.speedMetersPerSecond = over.length();

    if (this.speedMetersPerSecond > 0) {
      this.heading.copy(over).divideScalar(this.speedMetersPerSecond);
    }
  }

  /**
   * How much of the frame it was still in the air for.
   * @param lastHeight How high it was a frame ago
   * @hot
   */
  protected shareBefore(lastHeight: number) {
    const fallen = lastHeight - this._heightMeters;

    if (this.tire.isOnGround !== undefined || !(fallen > 0)) return 0;

    return Math.min(Math.max((lastHeight - TOUCH_METERS) / fallen, 0), 1);
  }
}
