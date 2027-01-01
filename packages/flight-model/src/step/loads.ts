import type { Thrust } from "../thrust";

/**
 * Each engine's thrust, worked out once a step.
 * @internal
 */
export const thrusts: Thrust[] = [];

/**
 * What pushes on the aircraft in its body's axes, but its weight.
 * @internal
 */
export const force = new Float64Array(3);

/**
 * And turns it about them.
 * @internal
 */
export const moment = new Float64Array(3);

/**
 * The nozzles' share of `moment`.
 * @internal
 */
export const nozzleMoment = new Float64Array(3);

/**
 * What `forces` last found, for whoever asked.
 * @internal
 */
export const found = {
  /** Across the wind and along it, newtons */
  lift: 0,
  drag: 0,
  thrust: 0,

  /** Kilograms a second */
  fuel: 0,

  /** Newtons a radian of angle of attack */
  slope: 0,
};

/**
 * What the aircraft being stepped weighs now, with the fuel it has left: its
 * turning inertia goes down as its mass does.
 * @internal
 */
export const mass = {
  /** With what it carries */
  kilograms: 0,
  fuelKilograms: Infinity,

  /** About the body's x, y and z through the middle of it all, kg m² */
  inertia: new Float64Array(3),

  /**
   * That middle, from where the clean aircraft's is: right, up and aft. The
   * state follows the clean one's, so nothing jumps when a store leaves
   */
  offset: new Float64Array(3),
  isOffset: false,
};

/**
 * The controls, as far as they have got.
 * @internal
 */
export const settings = {
  pitch: 0,
  roll: 0,
  yaw: 0,
  flaps: 0,
  gear: 0,

  /** How far the ground turns the air on to the wing, radians */
  groundTurn: 0,
};

/**
 * What the aircraft being stepped carries, added up by `sumLoads`.
 * @internal
 */
export const carried: { loads: Float64Array | null } = { loads: null };
