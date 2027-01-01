import type { Aircraft, Vec3 } from "./types";

/**
 * Where an aircraft starts.
 */
export type Placed = {
  /** Its model's origin in the world, metres */
  position?: Vec3;

  /**
   * Along where it points, metres a second. In the air by default 200, 60
   * behind propellers, and 0 for a helicopter
   */
  airspeedMetersPerSecond?: number;

  /** Which way it goes: nose right of the world's -z, degrees */
  headingDegrees?: number;

  /** Nose up and right wing down, degrees */
  pitchDegrees?: number;
  bankDegrees?: number;

  throttle?: number;

  /** How much fuel it has left, kilograms: full by default */
  fuelKilograms?: number;

  /**
   * Stand it on its wheels, gear down, on the ground under `position`, whose
   * height is then left alone. Its speed, 0 by default, is over the ground
   */
  isOnGround?: boolean;
};

/** How fast a propeller turns with its engine idling, over its rated speed */
const IDLING_SHARE = 0.3;

/** How fast one flies when nothing says, metres a second */
const cruiseOf = ({ rotors, propellers }: Aircraft): number => {
  if (rotors) return 0;

  return propellers.length > 0 ? 60 : 200;
};

/**
 * Where an aircraft starts, with what was left out filled in.
 * @param aircraft The aircraft
 * @param placed Where, as given
 * @returns All of it but the fuel, and how fast its propellers or rotors turn
 *   over their rated speed
 * @internal
 */
export const startOf = (
  aircraft: Aircraft,
  {
    position = [0, 0, 0],
    isOnGround = false,
    airspeedMetersPerSecond = isOnGround ? 0 : cruiseOf(aircraft),
    headingDegrees = 0,
    pitchDegrees = 0,
    bankDegrees = 0,
    throttle = isOnGround ? 0 : 0.6,
  }: Placed,
) => ({
  position,
  isOnGround,
  airspeedMetersPerSecond,
  headingDegrees,
  pitchDegrees,
  bankDegrees,
  throttle,
  rotorShare: isOnGround && !aircraft.rotors ? IDLING_SHARE : 1,
});
