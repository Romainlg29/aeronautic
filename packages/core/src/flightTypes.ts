import type { CaptureFrame } from "./capture";

/**
 * What can be written to a flight. Everything else follows from it.
 */
export type FlightInput = {
  /** True airspeed, in metres per second */
  airspeedMetersPerSecond: number;

  /**
   * The angle between the aircraft's forward axis and the oncoming air, in
   * the plane of its up axis, in radians. Positive with the nose above the
   * flight path
   */
  angleOfAttackRadians: number;

  /**
   * How far the oncoming air comes from one side, in radians. Positive when
   * it blows from the right, the nose left of the flight path
   */
  sideslipRadians: number;

  /** Lift over weight, in g: one in level flight, more in a pull */
  loadFactor: number;

  /**
   * Roll, pitch and yaw rates in the aircraft's own frame, in radians per
   * second: right wing down, nose up and nose right positive
   */
  rollRateRadiansPerSecond: number;
  pitchRateRadiansPerSecond: number;
  yawRateRadiansPerSecond: number;

  /**
   * How hard the engines run: 0 at idle, 1 at military power, on to 1.1 at
   * full reheat, as the afterburner reads it
   */
  throttle: number;

  /**
   * The pilot's controls. Stick and pedals from -1 to 1: right, aft (nose
   * up) and right pedal positive
   */
  roll: number;
  pitch: number;
  yaw: number;

  /**
   * Flaps, air brake and landing gear from 0 to 1: 1 is fully down, out and
   * down
   */
  flaps: number;
  airbrake: number;
  gear: number;

  /** Metres above sea level */
  altitudeMeters: number;

  /**
   * The gust it is in, along its own axes, in metres per second: air coming
   * from below, and from its left, positive. The flight model writes them, and
   * `CameraShake` shakes by them in place of its own
   */
  gustUpMetersPerSecond: number;
  gustRightMetersPerSecond: number;

  /** How much warmer the day is than the standard one, in kelvin */
  temperatureOffsetKelvin: number;

  /** Relative humidity, 0 to 1 */
  relativeHumidity: number;
};

/**
 * Everything a flight knows: what was written, and the air and the speeds
 * that follow from it.
 */
export type FlightValues = FlightInput & {
  /** The flight Mach number */
  mach: number;

  /** ½ρV², in pascals */
  dynamicPressurePascals: number;

  /**
   * The air: its temperature in kelvin, its pressure in pascals and as a share
   * of sea level's, its density in kg/m³ and as a share of sea level's on a
   * standard day, and the speed of sound in it
   */
  temperatureKelvin: number;
  pressurePascals: number;
  pressureRatio: number;
  densityKilogramsPerCubicMeter: number;
  densityRatio: number;
  soundMetersPerSecond: number;

  /** Where its vapour would condense, in kelvin */
  dewPointKelvin: number;

  /** The stagnation over static pressure an inlet recovers */
  ram: number;
};

/**
 * How `track` reads an object.
 */
export type FlightTrackOptions = CaptureFrame & {
  /**
   * Where sea level is on the world's y axis, in metres. Left out, the
   * altitude is not tracked and keeps whatever was written
   */
  seaLevelY?: number;

  /**
   * The wind, in world space, metres per second: the airspeed is the
   * object's speed through the air, not over the ground
   */
  windMetersPerSecond?: readonly [number, number, number];

  /**
   * Which way is up in the world, for the gravity in the load factor. +Y by
   * default
   */
  worldUp?: readonly [number, number, number];
};
