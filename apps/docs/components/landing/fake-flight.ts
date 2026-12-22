import { degreesToRadians, type Flight } from "@aeronautic/core";
import { angleOfAttackForLoad } from "@aeronautic/wing-vapor/physics";
import type { VaporAirframe } from "@aeronautic/wing-vapor";
import { Euler, type Object3D, Quaternion } from "three";
import { cruiseMach, START_THROTTLE } from "./flight-plan";
import type { Keys, Levers } from "./pilot";

/** What the gear, the flaps and the air brake take off the Mach number. */
const DRAG_MACH = { gear: 0.1, flaps: 0.05, airbrake: 0.15 };

/** How long it takes to get most of the way to a speed, and the stick over. */
const SPEED_SECONDS = 4;
const STICK_SECONDS = 0.15;

/** The g a stick held hard over pulls, back and forward, at Mach 0.9. */
const PULL_G = 8;
const PUSH_G = 3;

/** How fast the throttle runs with its key held, a second. */
const THROTTLE_RATE = 0.45;

// Stick and pedals hard over at Mach 0.9, in rad/s: quicker than the g it
// shows would turn it, for the feel of it
const ROLL_RATE = 4;
const PULL_RATE = 0.55;
const PUSH_RATE = 0.3;
const YAW_RATE = 0.3;

const LOWEST_ALPHA = degreesToRadians(-8);
const HIGHEST_ALPHA = degreesToRadians(25);

/** Right pedal yaws the nose right, the air then from the left. */
const SIDESLIP = degreesToRadians(-3);

/** The share of the way to a target covered in a frame. */
const ease = (deltaSeconds: number, timeSeconds: number) =>
  1 - Math.exp(-deltaSeconds / timeSeconds);

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/**
 * A flight that only seems to fly: its speed follows the throttle, and its g
 * and its rates the stick. It turns freely about its own axes, going nowhere.
 */
export class FakeFlight {
  /** What it writes to the flight, in place. */
  readonly input = {
    airspeedMetersPerSecond: 0,
    angleOfAttackRadians: 0,
    sideslipRadians: 0,
    loadFactor: 1,
    rollRateRadiansPerSecond: 0,
    pitchRateRadiansPerSecond: 0,
    yawRateRadiansPerSecond: 0,
    throttle: START_THROTTLE,
    roll: 0,
    pitch: 0,
    yaw: 0,
    gear: 0,
    flaps: 0,
    airbrake: 0,
  };

  protected mach = cruiseMach(START_THROTTLE);
  protected readonly euler = new Euler();
  protected readonly turn = new Quaternion();

  /**
   * Moves the controls and the speed, and works out what they pull.
   * @hot
   */
  step(flight: Flight, keys: Keys, levers: Levers, deltaSeconds: number) {
    const { input } = this;
    const sweep = ease(deltaSeconds, STICK_SECONDS);

    // The stick and pedals sweep over and spring back, as a keyboard's do
    input.pitch += (keys.pitch - input.pitch) * sweep;
    input.roll += (keys.roll - input.roll) * sweep;
    input.yaw += (keys.yaw - input.yaw) * sweep;
    input.throttle = clamp(
      input.throttle + keys.throttle * THROTTLE_RATE * deltaSeconds,
      0,
      1.1,
    );
    input.gear = levers.gear;
    input.flaps = levers.flaps;
    input.airbrake = levers.airbrake;

    const settled =
      cruiseMach(input.throttle) -
      DRAG_MACH.gear * levers.gear -
      DRAG_MACH.flaps * levers.flaps -
      DRAG_MACH.airbrake * levers.airbrake;

    this.mach += (settled - this.mach) * ease(deltaSeconds, SPEED_SECONDS);
    input.airspeedMetersPerSecond =
      this.mach * flight.values.soundMetersPerSecond;
    this.pull();
  }

  /**
   * Writes the flight, at the angle of attack its wing pulls that g at.
   * @hot
   */
  write(flight: Flight, airframe: VaporAirframe | undefined) {
    const { input } = this;

    input.angleOfAttackRadians = airframe
      ? clamp(
          angleOfAttackForLoad(
            airframe,
            input.loadFactor,
            input.airspeedMetersPerSecond,
            flight.air,
          ),
          LOWEST_ALPHA,
          HIGHEST_ALPHA,
        )
      : 0;
    flight.set(input);
  }

  /**
   * Turns the aircraft where it stands, about its own axes: rolling right
   * about -Z, pitching up about +X, yawing right about -Y.
   * @hot
   */
  rotate(attitude: Object3D, deltaSeconds: number) {
    this.euler.set(
      this.input.pitchRateRadiansPerSecond * deltaSeconds,
      -this.input.yawRateRadiansPerSecond * deltaSeconds,
      -this.input.rollRateRadiansPerSecond * deltaSeconds,
    );
    this.turn.setFromEuler(this.euler);
    attitude.quaternion.multiply(this.turn).normalize();
  }

  /** What the stick pulls and turns: more with the dynamic pressure. */
  protected pull() {
    const { input } = this;
    const { pitch, roll, yaw } = input;
    const authority = (this.mach / 0.9) ** 2;
    const isPulling = pitch > 0;

    input.loadFactor = clamp(
      1 + pitch * (isPulling ? PULL_G : PUSH_G) * authority,
      -PUSH_G,
      PULL_G + 1,
    );
    input.sideslipRadians = SIDESLIP * yaw;
    input.rollRateRadiansPerSecond = ROLL_RATE * roll * Math.min(authority, 1);
    input.pitchRateRadiansPerSecond =
      pitch * (isPulling ? PULL_RATE : PUSH_RATE) * Math.min(authority, 1);
    input.yawRateRadiansPerSecond = YAW_RATE * yaw;
  }
}
