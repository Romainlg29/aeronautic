import {
  SteadyVelocity,
  velocityThroughAir,
  type FlightValues,
} from "@aeronautic/core";
import {
  type AudioListener,
  type Object3D,
  type Quaternion,
  Vector3,
} from "three";
import { createSoundSource, SoundPath, type Listening } from "./path/SoundPath";

// The aircraft's and the listener's ways through still air
// See docs/design/engine-sound.md

/** A jump faster than this is a cut or a moved origin, not flight. */
const FASTEST_METERS_PER_SECOND = 2500;

/**
 * How long a speed read off positions takes to be heard: what is left of the
 * steps the app's physics takes would warble
 */
const EASING_SECONDS = 0.1;

/** How long it looks before it trusts what it reads: `SteadyVelocity`'s window */
const SETTLING_SECONDS = 0.2;

/** Two fronts made closer together than this are one, its middle moved. */
const FRONT_SECONDS = 0.25;

/** The stream `velocityThroughAir` reads, written in place. */
const stream = {
  speedMetersPerSecond: 0,
  cosAlpha: 1,
  sinAlpha: 0,
  flowZ: 0,
};

const scratchScale = new Vector3();
const scratchPosition = new Vector3();
const scratchEars = new Vector3();

/**
 * Follows the aircraft and the listener, in the frame of the still air: it is
 * the air that sound runs through, whichever of the two the scene holds still.
 * @internal
 */
export class Movement {
  readonly path = new SoundPath();

  /** The aircraft now, and as it was when what is heard now left it */
  readonly now = createSoundSource();
  readonly source = createSoundSource();

  /** The listener, in the still air, and how fast */
  readonly ears = new Vector3();
  readonly earsVelocity = new Vector3();

  delaySeconds = -1;

  /** The aircraft as it made the shock front that came by in this frame */
  readonly front = createSoundSource();

  /** How long ago it made it, or -1 in a frame when none came by */
  frontDelaySeconds = -1;

  protected _frontMadeSeconds = -Infinity;
  protected readonly _before: Listening = {
    position: new Vector3(),
    timeSeconds: 0,
  };
  protected readonly _now: Listening = { position: this.ears, timeSeconds: 0 };
  protected _timeSeconds = 0;
  protected _isStarted = false;
  protected _trackedSeconds = 0;
  protected readonly _scenePosition = new Vector3();
  protected readonly _flown = new SteadyVelocity(FASTEST_METERS_PER_SECOND);
  protected readonly _heard = new SteadyVelocity(FASTEST_METERS_PER_SECOND);

  /** Forget the path flown */
  reset() {
    this.path.reset();
    this._timeSeconds = 0;
    this._isStarted = false;
    this._trackedSeconds = 0;
    this._flown.reset();
    this._heard.reset();
    this.delaySeconds = -1;
    this.frontDelaySeconds = -1;
    this._frontMadeSeconds = -Infinity;
  }

  /**
   * Move the two on by a frame.
   * @param object The aircraft
   * @param frame How its canonical frame is turned on it
   * @param values Its flight
   * @param deltaSeconds How long the frame was
   * @hot
   */
  fly(
    object: Object3D,
    frame: Quaternion,
    values: Readonly<FlightValues>,
    deltaSeconds: number,
  ) {
    const { position, velocity, attitude } = this.now;

    object.matrixWorld.decompose(scratchPosition, attitude, scratchScale);
    attitude.multiply(frame);

    if (values.airspeedMetersPerSecond > 0) {
      stream.speedMetersPerSecond = values.airspeedMetersPerSecond;
      stream.cosAlpha = Math.cos(values.angleOfAttackRadians);
      stream.sinAlpha = Math.sin(values.angleOfAttackRadians);
      velocityThroughAir(stream, attitude, velocity);
    } else {
      // Nobody says how fast it flies: as it moves, through still air
      this.follow(velocity, this._flown, scratchPosition, deltaSeconds);

      // Its first frames can't tell how it had flown until then
      if (this._trackedSeconds < SETTLING_SECONDS) this.path.reset();
    }

    this._trackedSeconds += Math.max(deltaSeconds, 0);

    if (this._isStarted) position.addScaledVector(velocity, deltaSeconds);

    this._timeSeconds += Math.max(deltaSeconds, 0);
    this._scenePosition.copy(scratchPosition);
    this.path.record(this._timeSeconds, this.now);
  }

  /**
   * Hear the aircraft as it was.
   * @param listener The ears
   * @param soundMetersPerSecond How fast sound runs
   * @param deltaSeconds How long the frame was
   * @hot
   */
  hear(
    listener: AudioListener,
    soundMetersPerSecond: number,
    deltaSeconds: number,
  ) {
    // Where the aircraft is in the air, less where it is in the scene
    scratchEars
      .setFromMatrixPosition(listener.matrixWorld)
      .sub(this._scenePosition)
      .add(this.now.position);

    this.follow(this.earsVelocity, this._heard, scratchEars, deltaSeconds);
    this._before.position.copy(this.ears);
    this._before.timeSeconds = this._timeSeconds - deltaSeconds;
    this._now.timeSeconds = this._timeSeconds;
    this.ears.copy(scratchEars);
    this._isStarted = true;
    this.delaySeconds = this.path.hear(
      this.ears,
      this._timeSeconds,
      soundMetersPerSecond,
      this.source,
    );
    this.meetFront(soundMetersPerSecond, deltaSeconds);
  }

  /**
   * See whether a shock front went by the listener in this frame.
   * @hot
   */
  protected meetFront(soundMetersPerSecond: number, deltaSeconds: number) {
    this.frontDelaySeconds = -1;

    // A cut goes through fronts that never went by
    const isCut =
      this._before.position.distanceTo(this.ears) >
      FASTEST_METERS_PER_SECOND * Math.max(deltaSeconds, 1 / 30);

    if (isCut || this._trackedSeconds < SETTLING_SECONDS) return;

    const delay = this.path.findFront(
      this._before,
      this._now,
      soundMetersPerSecond,
      this.front,
    );

    if (delay < 0) return;

    // Ears that fly along with the aircraft stay where they are in its cone
    const isAlong =
      this.earsVelocity.distanceTo(this.front.velocity) <
      soundMetersPerSecond / 2;
    const madeSeconds = this._timeSeconds - delay;
    const isSame =
      Math.abs(madeSeconds - this._frontMadeSeconds) < FRONT_SECONDS;

    if (isAlong || isSame) return;

    this._frontMadeSeconds = madeSeconds;
    this.frontDelaySeconds = delay;
  }

  /**
   * Ease a velocity to what is read off a position, once that can be trusted.
   * @hot
   */
  protected follow(
    velocity: Vector3,
    steady: SteadyVelocity,
    position: Vector3,
    deltaSeconds: number,
  ) {
    const read = steady.read(position, deltaSeconds);

    if (this._trackedSeconds < SETTLING_SECONDS) velocity.copy(read);
    else {
      velocity.lerp(
        read,
        1 - Math.exp(-Math.max(deltaSeconds, 0) / EASING_SECONDS),
      );
    }
  }
}
