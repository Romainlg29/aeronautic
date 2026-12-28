import {
  AIR_GAS_CONSTANT,
  speedOfSound,
  standardAtmosphere,
} from "@aeronautic/core";
import { clamp, supersonicShare } from "../regime";
import { STATE, type Air } from "../stateLayout";

/**
 * The air coming past the aircraft being stepped, in its body's axes: x
 * right, y up, z aft. Worked out once a step, and read by everything in it.
 * @internal
 */
export type Flow = {
  right: number;
  up: number;
  aft: number;

  /** The aircraft's own turn about each axis, radians a second */
  turnX: number;
  turnY: number;
  turnZ: number;

  densityKilogramsPerCubicMeter: number;
  pressurePascals: number;
  temperatureKelvin: number;
  airspeedMetersPerSecond: number;
  mach: number;

  /** How supersonic it is, 0 to 1 */
  fast: number;

  angleOfAttackRadians: number;

  /** Positive with the air from the right */
  sideslipRadians: number;
};

/**
 * The body's axes in the world, a row each: right, up, then aft.
 * @internal
 */
export const axes = new Float64Array(9);

/**
 * The one flow: aircraft are stepped one after another.
 * @internal
 */
export const flow: Flow = {
  right: 0,
  up: 0,
  aft: 0,
  turnX: 0,
  turnY: 0,
  turnZ: 0,
  densityKilogramsPerCubicMeter: 0,
  pressurePascals: 0,
  temperatureKelvin: 0,
  airspeedMetersPerSecond: 0,
  mach: 0,
  fast: 0,
  angleOfAttackRadians: 0,
  sideslipRadians: 0,
};

/**
 * Read the body's axes off its attitude.
 * @param state Every aircraft's state
 * @param at Where this one's starts
 * @hot
 */
const readAxes = (state: Float64Array, at: number) => {
  const qx = state[at + STATE.attitude];
  const qy = state[at + STATE.attitude + 1];
  const qz = state[at + STATE.attitude + 2];
  const qw = state[at + STATE.attitude + 3];

  axes[0] = 1 - 2 * (qy * qy + qz * qz);
  axes[1] = 2 * (qx * qy + qw * qz);
  axes[2] = 2 * (qx * qz - qw * qy);
  axes[3] = 2 * (qx * qy - qw * qz);
  axes[4] = 1 - 2 * (qx * qx + qz * qz);
  axes[5] = 2 * (qy * qz + qw * qx);
  axes[6] = 2 * (qx * qz + qw * qy);
  axes[7] = 2 * (qy * qz - qw * qx);
  axes[8] = 1 - 2 * (qx * qx + qy * qy);
};

/**
 * Read the day at the aircraft's height.
 * @param altitudeMeters Its height above sea level
 * @param air The day
 * @returns The speed of sound
 * @hot
 */
const readDay = (altitudeMeters: number, air: Air): number => {
  const standard = standardAtmosphere(altitudeMeters);

  flow.temperatureKelvin = Math.max(
    standard.temperatureKelvin + air.temperatureOffsetKelvin,
    100,
  );
  flow.pressurePascals = standard.pressurePascals;
  flow.densityKilogramsPerCubicMeter =
    standard.pressurePascals / (AIR_GAS_CONSTANT * flow.temperatureKelvin);

  return speedOfSound(flow.temperatureKelvin);
};

/**
 * Read the air coming past an aircraft into `flow`, and its axes into `axes`.
 * @param state Every aircraft's state
 * @param at Where this one's starts
 * @param air The day
 * @param gust And the gust it is in, in the body's axes
 * @hot
 * @internal
 */
export const readFlow = (
  state: Float64Array,
  at: number,
  air: Air,
  gust: Float64Array,
) => {
  const sound = readDay(state[at + 1] - air.seaLevelY, air);

  readAxes(state, at);

  const x = air.windMetersPerSecond[0] - state[at + STATE.velocity];
  const y = air.windMetersPerSecond[1] - state[at + STATE.velocity + 1];
  const z = air.windMetersPerSecond[2] - state[at + STATE.velocity + 2];

  flow.right = x * axes[0] + y * axes[1] + z * axes[2] + gust[0];
  flow.up = x * axes[3] + y * axes[4] + z * axes[5] + gust[1];
  flow.aft = x * axes[6] + y * axes[7] + z * axes[8] + gust[2];
  flow.turnX = state[at + STATE.turn];
  flow.turnY = state[at + STATE.turn + 1];
  flow.turnZ = state[at + STATE.turn + 2];

  const speed = Math.sqrt(
    flow.right * flow.right + flow.up * flow.up + flow.aft * flow.aft,
  );
  const isMoving = speed > 1e-3;

  flow.airspeedMetersPerSecond = speed;
  flow.mach = speed / sound;
  flow.fast = supersonicShare(flow.mach);
  flow.angleOfAttackRadians = isMoving ? Math.atan2(flow.up, flow.aft) : 0;

  // From the right is toward -x, and positive
  flow.sideslipRadians = isMoving
    ? Math.asin(clamp(-flow.right / speed, -1, 1))
    : 0;
};
