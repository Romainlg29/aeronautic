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
} as const;

/** @internal */
export const STATE_STRIDE = 24;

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
} as const;

/** @internal */
export const CONTROL_STRIDE = 7;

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
} as const;

/** @internal */
export const RESULT_STRIDE = 15;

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
};
