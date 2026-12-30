import type { Vector3 } from "three";

// What a `FlightModel` writes for whoever draws or sounds the aircraft

/**
 * Where to write how a wheel stands, as a `<Tire>`'s ref has it.
 */
export type WheelContact = {
  isOnGround?: boolean;

  /** What it carries: the last, once it is off the ground */
  loadNewtons?: number;

  /** How far up its leg is from where the model has it: down if negative */
  travelMeters?: number;
};

/**
 * Where to write what of an aircraft's skin hits the ground.
 */
export type BodyContact = {
  /** Whether any of it is on the ground */
  isOnGround?: boolean;

  /** The hardest that one place is pressed: 0 if none is */
  loadNewtons?: number;

  /** The model's name for what is there, or an empty one */
  part?: string;

  /** Where that is in the model's frame, for sparks: put a vector here */
  position?: Vector3;

  /**
   * How fast it came into the ground since the last frame: about 0 while it
   * slides. Past some metres a second of it, yours to say, it is a crash
   */
  impactMetersPerSecond?: number;
};

/**
 * Where to write what a propeller or a rotor does, by the names `<Rotor>` of
 * `@aeronautic/rotor` and the sounds of `@aeronautic/engine-sound` take.
 */
export type BladeState = {
  rotorSpeedRadiansPerSecond?: number;
  bladePitchRadians?: number;
  thrustNewtons?: number;
  shaftPowerWatts?: number;
};
