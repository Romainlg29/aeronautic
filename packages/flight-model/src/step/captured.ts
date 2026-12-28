import { CHANNEL, CHANNEL_COUNT } from "../capture/channels";
import type { FlightData } from "../capture/readFlightData";
import type { CapturedAirframe } from "../types";
import type { Flow } from "./flow";
import { force, found, moment, settings } from "./loads";

// The air on an aircraft whose tables were captured, as `FlightData::push`
// in crates/flight-data has it, line for line

/** The tables where the aircraft now flies */
const row = new Float64Array(CHANNEL_COUNT);

/** Where a value is on an axis: the step it is on, and how far along it */
const place = { step: 0, share: 0 };

/**
 * Find a value on an axis, into `place`. Past either end the end holds.
 * @param axis Numbers that grow
 * @param value The value
 * @hot
 */
const findOn = (axis: Float32Array, value: number) => {
  let step = 0;

  while (step < axis.length - 2 && axis[step + 1] <= value) step++;

  const share = (value - axis[step]) / (axis[step + 1] - axis[step]);

  place.step = step;
  place.share = share > 0 ? Math.min(share, 1) : 0;
};

/**
 * Read the tables at a Mach number and an angle, into `row`.
 * @param data The tables
 * @param mach The Mach number
 * @param angleOfAttackRadians The angle
 * @hot
 */
const readRow = (
  data: FlightData,
  mach: number,
  angleOfAttackRadians: number,
) => {
  const { machs, anglesOfAttackRadians, rows } = data;

  findOn(machs, mach);

  const machStep = place.step;
  const machShare = place.share;

  findOn(anglesOfAttackRadians, angleOfAttackRadians);

  const stride = anglesOfAttackRadians.length * CHANNEL_COUNT;
  const low = machStep * stride + place.step * CHANNEL_COUNT;
  const high = low + stride;

  for (let channel = 0; channel < CHANNEL_COUNT; channel++) {
    const slow = rows[low + channel];
    const fast = rows[high + channel];
    const slowNext = rows[low + CHANNEL_COUNT + channel];
    const fastNext = rows[high + CHANNEL_COUNT + channel];
    const slower = slow + (slowNext - slow) * place.share;
    const faster = fast + (fastNext - fast) * place.share;

    row[channel] = slower + (faster - slower) * machShare;
  }
};

/**
 * Add what the air does to it however it turns, for the stick and the slip.
 * @param data The tables
 * @param slip The sine of its sideslip, the air from the right positive
 * @param pressure The dynamic pressure
 * @param dirtySquareMeters The drag of whatever is hanging out of it
 * @hot
 */
const addSteady = (
  data: FlightData,
  slip: number,
  pressure: number,
  dirtySquareMeters: number,
) => {
  const { pitch, roll, yaw, flaps } = settings;
  // The wing feels only the air that comes straight along it
  const straight = pressure * (1 - slip * slip);
  const across = -slip * Math.abs(slip) * data.crossflowSquareMeters;

  force[0] +=
    pressure *
    (slip * row[CHANNEL.slipRight] +
      across +
      roll * row[CHANNEL.rollRight] +
      yaw * row[CHANNEL.yawRight]);
  force[1] +=
    straight *
    (row[CHANNEL.up] +
      pitch * row[CHANNEL.pullUp] +
      flaps * row[CHANNEL.flapsUp]);
  force[2] +=
    pressure *
    (row[CHANNEL.aft] +
      dirtySquareMeters +
      pitch * pitch * row[CHANNEL.pullAft] +
      yaw * yaw * row[CHANNEL.yawAft] +
      flaps * row[CHANNEL.flapsAft]);
  moment[0] +=
    straight *
    (row[CHANNEL.noseUp] +
      pitch * row[CHANNEL.pullNoseUp] +
      flaps * row[CHANNEL.flapsNoseUp]);
  moment[1] +=
    pressure *
    (slip * row[CHANNEL.slipNoseLeft] +
      across * data.crossflowAtMeters +
      roll * row[CHANNEL.rollNoseLeft] +
      yaw * row[CHANNEL.yawNoseLeft]);
  moment[2] +=
    pressure *
    (slip * row[CHANNEL.slipWingUp] +
      roll * row[CHANNEL.rollWingUp] +
      yaw * row[CHANNEL.yawWingUp]);
};

/**
 * Add what its own turn does: the damping, and how yaw and roll couple.
 * @param flow The air past it
 * @param mass Half the density times the speed
 * @hot
 */
const addTurning = (flow: Flow, mass: number) => {
  const noseUp = flow.turnX * mass;
  const noseLeft = flow.turnY * mass;
  const wingUp = flow.turnZ * mass;

  force[0] +=
    noseLeft * row[CHANNEL.yawRateRight] + wingUp * row[CHANNEL.rollRateRight];
  force[1] += noseUp * row[CHANNEL.pitchRateUp];
  moment[0] += noseUp * row[CHANNEL.pitchRateNoseUp];
  moment[1] +=
    noseLeft * row[CHANNEL.yawRateNoseLeft] +
    wingUp * row[CHANNEL.rollRateNoseLeft];
  moment[2] +=
    noseLeft * row[CHANNEL.yawRateWingUp] +
    wingUp * row[CHANNEL.rollRateWingUp];
};

/**
 * Add all that the air does to a captured aircraft.
 * @param airframe Its tables, and where its mass is on them
 * @param flow The air past it
 * @param dirtySquareMeters The drag of whatever is hanging out of it
 * @hot
 * @internal
 */
export const addCaptured = (
  airframe: CapturedAirframe,
  flow: Flow,
  dirtySquareMeters: number,
) => {
  const { data, fromCaptured, liftSlopes } = airframe;
  const speed = flow.airspeedMetersPerSecond;
  const mass = (flow.densityKilogramsPerCubicMeter * speed) / 2;
  const slip = speed > 1e-3 ? -flow.right / speed : 0;
  const right = fromCaptured[0];
  const up = fromCaptured[1];
  const aft = fromCaptured[2];

  readRow(data, flow.mach, flow.angleOfAttackRadians);
  addSteady(data, slip, mass * speed, dirtySquareMeters);
  addTurning(flow, mass);

  // The tables turn it about the mass they were captured with
  moment[0] -= up * force[2] - aft * force[1];
  moment[1] -= aft * force[0] - right * force[2];
  moment[2] -= right * force[1] - up * force[0];

  findOn(data.machs, flow.mach);

  const slope = liftSlopes[place.step];

  found.slope =
    mass * speed * (slope + (liftSlopes[place.step + 1] - slope) * place.share);
};
