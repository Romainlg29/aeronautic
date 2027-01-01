/**
 * An aircraft's state, by offset
 * @internal
 */
export const STATE = {
  /** Where its centre of mass is, and how fast it goes, in the world */
  position: 0,
  velocity: 3,
  /** Its body's axes in the world, x y z w */
  attitude: 6,
  /** Its turn about its own axes, radians a second */
  turn: 10,
  /** Where the engines and the controls have got to */
  throttle: 13,
  pitch: 14,
  roll: 15,
  yaw: 16,
  flaps: 17,
  airbrake: 18,
  gear: 19,
  /**
   * How much each full control turns it, newton metres, nose up, nose right
   * and right wing down; and how many steps until that is worked out again
   */
  effect: 20,
  effectIn: 23,
  brake: 24,
  /**
   * Where the stick's surfaces have been for a while, and what the full stick
   * lifts by itself, newtons
   */
  trim: 25,
  pitchLift: 26,
  /** The fuel it has burned, kilograms */
  burned: 27,
  /** How fast the blades turn, over their rated speed */
  rotorShare: 28,
  /** Their pitch, radians: 0 until the first step settles it */
  bladePitch: 29,
  /** How far a helicopter's disc leans from its shaft, radians */
  discAft: 30,
  discRight: 31,
  /** And how far over its pushes have it lean for a while, body level */
  leanAft: 32,
  leanRight: 33,
} as const;

/** @internal */
export const STATE_STRIDE = 34;

/**
 * What an aircraft is told, by offset: as `FlightInput`'s own
 * @internal
 */
export const CONTROL = {
  throttle: 0,
  pitch: 1,
  roll: 2,
  yaw: 3,
  flaps: 4,
  airbrake: 5,
  gear: 6,
  brake: 7,
} as const;

/**
 * And the ground under it, by offset: a plane in the world, its normal up and
 * how far the world's origin is above it. A normal of 0 is no ground
 * @internal
 */
export const GROUND = { normal: 8, constant: 11 } as const;

/** @internal */
export const CONTROL_STRIDE = 12;

/**
 * The most wheels an aircraft has
 * @internal
 */
export const MOST_WHEELS = 8;

/**
 * What a step made of it, by offset
 * @internal
 */
export const RESULT = {
  airspeed: 0,
  angleOfAttack: 1,
  sideslip: 2,
  loadFactor: 3,
  lift: 4,
  drag: 5,
  thrust: 6,
  fuelFlow: 7,
  mach: 8,
  /** The moments about the body's axes, newton metres */
  moment: 9,
  /** And the share of them the nozzles make */
  nozzleMoment: 12,
  /** Above the ground under it, metres */
  height: 15,
  wheelsOnGround: 16,
  /** All of it, and the fuel that is left: endless if none was given, kg */
  mass: 17,
  fuel: 18,
  /** The gust it is in, along the body's axes, metres a second */
  gustRight: 19,
  gustUp: 20,
  /**
   * What of its skin is on the ground: how many points now, and over the frame
   * the hardest load on one, which it is or -1, and the fastest one came in
   */
  pointsOnGround: 21,
  scrapeLoad: 22,
  scrapePoint: 23,
  impact: 24,
} as const;

/**
 * Then each wheel's: what it carries, newtons, and how far up its leg is
 * from where the model has it, metres
 * @internal
 */
export const WHEEL = { first: 25, stride: 2, load: 0, travel: 1 } as const;

/**
 * The most propellers and rotors an aircraft has
 * @internal
 */
export const MOST_BLADED = 4;

/**
 * Then what each propeller or rotor does: how fast it turns, its blades'
 * pitch, what it pushes with and the power that takes
 * @internal
 */
export const BLADES = {
  first: WHEEL.first + MOST_WHEELS * WHEEL.stride,
  stride: 4,
  rotorSpeed: 0,
  pitch: 1,
  thrust: 2,
  power: 3,
} as const;

/** @internal */
export const RESULT_STRIDE = BLADES.first + MOST_BLADED * BLADES.stride;

/**
 * The day an aircraft flies in.
 */
export type Air = {
  /** How much warmer than the standard day, kelvin */
  temperatureOffsetKelvin: number;

  /** In the world, metres a second */
  windMetersPerSecond: readonly [number, number, number];

  /** Where sea level is on the world's y */
  seaLevelY: number;

  /**
   * The most the ground holds a tire with, over its load: 0.7 on a dry
   * runway, about 0.35 on a wet one and 0.1 on ice
   */
  groundFriction: number;

  /**
   * How rough the air is, as `CameraShake` has it: the root mean square of its
   * gusts up and down. 0.8 is light, 1.5 moderate and 2.3 severe
   */
  gustMetersPerSecond: number;
};
