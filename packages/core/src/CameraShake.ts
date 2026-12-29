import { type Camera, Euler, Quaternion, Vector3 } from "three";
import type { Flight } from "./Flight";
import { takeSettings } from "./settings";
import {
  type CameraShakeOptions,
  type CameraShakeSettings,
  defaultCameraShakeSettings,
} from "./shake/cameraShakeOptions";
import {
  buffetAcceleration,
  gustAcceleration,
  gustSeconds,
  hasOwnGusts,
  HIGHEST_LIFT,
  LIFT_SLOPE,
} from "./shake/shaking";
import { ShakenWing } from "./shake/ShakenWing";
import { type JoltVelocity, ShakeMount } from "./shake/ShakeMount";
import { GustNoise, ModeNoise, NormalRandom } from "./shake/ShakeNoise";

// A camera in an airframe the air shakes
// See docs/design/core.md, "The camera's shake"

const STEP_SECONDS = 1 / 240;

/** A tab that comes back does not owe the shake it missed. */
const LONGEST_FRAME_SECONDS = 0.1;

const HIGHEST_MOUNT_HERTZ = 60;

/** How lightly the airframe's bending is damped in the air. An estimate. */
const BUFFET_DAMPING_RATIO = 0.1;

/** What of each goes sideways: a fin is smaller than a wing. Estimates. */
const SIDE_GUST_SHARE = 0.25;
const SIDE_BUFFET_SHARE = 0.5;

/**
 * A camera shaken as its aircraft is: by the air's gusts, by the wing's buffet
 * past its angle of attack, and by the jolts it is given.
 *
 * Each frame `restore` the camera, move it, `update` the shake, `apply` it and
 * draw.
 * @example
 * ```tsx
 * import { CameraShake, Flight } from "@aeronautic/core";
 * import { PerspectiveCamera } from "three";
 *
 * const flight = new Flight({ airspeedMetersPerSecond: 220 });
 * const camera = new PerspectiveCamera();
 * const shake = new CameraShake({ flight, gustMetersPerSecond: 1.5 });
 *
 * export const frame = (deltaSeconds: number) => {
 *   shake.restore();
 *   camera.position.set(0, 1.2, -4);
 *   shake.update(deltaSeconds);
 *   shake.apply(camera);
 * };
 *
 * // The wheels touch down at 1.5 m/s, their struts taking 0.15 s of it
 * shake.jolt([0, 1.5, 0], 0.15);
 * ```
 */
export class CameraShake {
  /** The flight that shakes it, or null for the jolts alone */
  flight: Flight | null;

  protected _settings: Required<CameraShakeSettings>;
  protected readonly _spring = { radiansPerSecond: 0, dampingRatio: 0 };

  protected readonly _random: NormalRandom;
  protected readonly _upGust = new GustNoise();
  protected readonly _sideGust = new GustNoise();
  protected readonly _upBuffet = new ModeNoise();
  protected readonly _sideBuffet = new ModeNoise();
  protected readonly _mount = new ShakeMount();
  protected _owedSeconds = 0;

  /** The captured wing, if there is one */
  protected _wing: ShakenWing | null = null;

  // How hard the air shakes it this frame, in m/s²: by each metre a second of
  // its gusts, and by its buffet
  protected _gustAcceleration = 0;
  protected _buffetAcceleration = 0;

  protected _camera: Camera | null = null;
  protected readonly _placed = new Vector3();
  protected readonly _turned = new Quaternion();
  protected readonly _shakenPlace = new Vector3();
  protected readonly _shakenTurn = new Quaternion();

  protected readonly _offset = new Vector3();
  protected readonly _angles = new Euler();
  protected readonly _turn = new Quaternion();

  constructor({
    flight = null,
    seed = 1,
    ...settings
  }: CameraShakeOptions = {}) {
    this.flight = flight;
    this._random = new NormalRandom(seed);
    this._settings = takeSettings(defaultCameraShakeSettings(), settings);
    this.setSpring();
    this.setWing();
  }

  /** Every setting, as it is used */
  get settings(): Readonly<Required<CameraShakeSettings>> {
    return this._settings;
  }

  /**
   * Replace every setting: one left out goes back to its default.
   * @param settings The settings
   */
  setSettings(settings: CameraShakeSettings) {
    this._settings = takeSettings(defaultCameraShakeSettings(), settings);
    this.setSpring();
    this.setWing();
  }

  /**
   * Jolt the airframe: a touchdown, a gun's recoil, a blast.
   * @param velocityMetersPerSecond How its velocity changes: to the camera's
   * right, up and back
   * @param durationSeconds How long that takes. At once by default
   */
  jolt(velocityMetersPerSecond: JoltVelocity, durationSeconds = 0) {
    this._mount.jolt(velocityMetersPerSecond, durationSeconds);
  }

  /**
   * Shake on, by a frame.
   * @param deltaSeconds How long since the last one
   * @hot
   */
  update(deltaSeconds: number) {
    this._owedSeconds +=
      Math.min(Math.max(deltaSeconds, 0), LONGEST_FRAME_SECONDS) *
      Math.max(this._settings.timeScale, 0);

    this.readFlight();

    while (this._owedSeconds >= STEP_SECONDS) {
      this._owedSeconds -= STEP_SECONDS;
      this.step();
    }
  }

  /**
   * Move a camera by the shake, from where it is. `restore` puts it back: call
   * it before anything moves the camera again.
   * @param camera The camera
   * @hot
   */
  apply(camera: Camera) {
    this.restore();

    const { leverMeters, strength } = this._settings;
    const right = this.along(0) * strength;
    const up = this.along(1) * strength;
    const back = this.along(2) * strength;

    this._camera = camera;
    this._placed.copy(camera.position);
    this._turned.copy(camera.quaternion);

    this._offset.set(right, up, back).applyQuaternion(camera.quaternion);
    this._angles.set((up + back) / leverMeters, 0, -right / leverMeters);

    camera.position.add(this._offset);
    camera.quaternion.multiply(this._turn.setFromEuler(this._angles));
    camera.updateMatrixWorld();

    this._shakenPlace.copy(camera.position);
    this._shakenTurn.copy(camera.quaternion);
  }

  /**
   * Put the camera back where it was before `apply`, unless something else has
   * moved it since.
   * @hot
   */
  restore() {
    const camera = this._camera;

    if (camera === null) return;

    this._camera = null;

    if (camera.position.equals(this._shakenPlace)) {
      camera.position.copy(this._placed);
    }

    if (camera.quaternion.equals(this._shakenTurn)) {
      camera.quaternion.copy(this._turned);
    }
  }

  /** Still again, as after a cut to another view */
  reset() {
    this._mount.reset();
    this._owedSeconds = 0;
  }

  /** Puts the camera back */
  dispose() {
    this.restore();
  }

  protected setSpring() {
    const { mountHertz, mountDampingRatio } = this._settings;

    this._spring.radiansPerSecond =
      2 * Math.PI * Math.min(mountHertz, HIGHEST_MOUNT_HERTZ);
    this._spring.dampingRatio = mountDampingRatio;
  }

  protected setWing() {
    const { lift } = this._settings;

    if (lift === (this._wing?.table ?? null)) return;

    this._wing = lift && new ShakenWing(lift);
  }

  /**
   * How hard the air shakes it, once a frame: the flight does not change
   * between the steps.
   * @hot
   */
  protected readFlight() {
    const { flight, _settings: settings, _wing: wing } = this;

    if (flight === null) return;

    const { values } = flight;
    let slope = LIFT_SLOPE / settings.wingLoadingKilogramsPerSquareMeter;
    let highest = HIGHEST_LIFT / settings.wingLoadingKilogramsPerSquareMeter;

    if (wing !== null) {
      const { massKilograms } = settings;

      slope =
        wing.slopeAt(values.angleOfAttackRadians, values.mach) / massKilograms;
      highest = wing.highestAt(values.mach) / massKilograms;
    }

    this._gustAcceleration = gustAcceleration(
      values,
      hasOwnGusts(values) ? 1 : settings.gustMetersPerSecond,
      slope,
    );
    this._buffetAcceleration = buffetAcceleration(values, settings, highest);
  }

  /**
   * Where the camera is along an axis, between the last two steps.
   * @hot
   */
  protected along(axis: number): number {
    const { offset, previous } = this._mount;
    const share = this._owedSeconds / STEP_SECONDS;

    return previous[axis] + (offset[axis] - previous[axis]) * share;
  }

  /** @hot */
  protected step() {
    const { flight, _mount: mount, _spring: spring } = this;
    let up = 0;
    let side = 0;

    if (flight !== null) {
      this.stepNoise(flight);

      const { values } = flight;
      const isOwn = hasOwnGusts(values);
      const gust = this._gustAcceleration;
      const upward = isOwn ? values.gustUpMetersPerSecond : this._upGust.value;
      const sideways = isOwn
        ? values.gustRightMetersPerSecond
        : this._sideGust.value;
      const buffet = this._buffetAcceleration;

      up = gust * upward + buffet * this._upBuffet.value;
      side =
        SIDE_GUST_SHARE * gust * sideways +
        SIDE_BUFFET_SHARE * buffet * this._sideBuffet.value;
    }

    mount.step(0, side, STEP_SECONDS, spring);
    mount.step(1, up, STEP_SECONDS, spring);
    mount.step(2, 0, STEP_SECONDS, spring);
    mount.endJolts(STEP_SECONDS);
  }

  /** @hot */
  protected stepNoise(flight: Flight) {
    const random = this._random;
    const lasting = gustSeconds(flight.values);
    const { buffetHertz } = this._settings;

    this._upGust.step(random, STEP_SECONDS, lasting);
    this._sideGust.step(random, STEP_SECONDS, lasting);
    this._upBuffet.step(
      random,
      STEP_SECONDS,
      buffetHertz,
      BUFFET_DAMPING_RATIO,
    );
    this._sideBuffet.step(
      random,
      STEP_SECONDS,
      buffetHertz,
      BUFFET_DAMPING_RATIO,
    );
  }
}
