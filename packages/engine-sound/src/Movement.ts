import { velocityThroughAir, type FlightValues } from "@aeronautic/core";
import {
  type AudioListener,
  type Object3D,
  type Quaternion,
  Vector3,
} from "three";
import { createSoundSource, SoundPath } from "./path/SoundPath";

// The aircraft's and the listener's ways through still air
// See docs/design/engine-sound.md

/** A jump faster than this is a cut or a moved origin, not flight. */
const FASTEST_METERS_PER_SECOND = 2500;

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

  protected _timeSeconds = 0;
  protected _isStarted = false;
  protected _isTracked = false;
  protected readonly _scenePosition = new Vector3();

  /** Forget the path flown */
  reset() {
    this.path.reset();
    this._timeSeconds = 0;
    this._isStarted = false;
    this._isTracked = false;
    this.delaySeconds = -1;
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
    } else if (this._isStarted && deltaSeconds > 0) {
      // Nobody says how fast it flies: as it moves, through still air
      velocity
        .subVectors(scratchPosition, this._scenePosition)
        .divideScalar(deltaSeconds);

      if (velocity.length() > FASTEST_METERS_PER_SECOND) velocity.set(0, 0, 0);

      // The first frame could not tell how it had flown until then
      if (!this._isTracked) this.path.reset();

      this._isTracked = true;
    }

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

    if (this._isStarted && deltaSeconds > 0) {
      this.earsVelocity
        .subVectors(scratchEars, this.ears)
        .divideScalar(deltaSeconds);

      if (this.earsVelocity.length() > FASTEST_METERS_PER_SECOND) {
        this.earsVelocity.set(0, 0, 0);
      }
    }

    this.ears.copy(scratchEars);
    this._isStarted = true;
    this.delaySeconds = this.path.hear(
      this.ears,
      this._timeSeconds,
      soundMetersPerSecond,
      this.source,
    );
  }
}
