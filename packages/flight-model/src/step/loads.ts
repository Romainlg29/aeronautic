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
