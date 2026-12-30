import { type AxisPlace, placeOnAxis } from "@aeronautic/core";
import { DRAG_STRIDE, LOAD } from "../capture/additions";
import { CHANNEL, CHANNEL_COUNT } from "../capture/channels";
import type { FlightData } from "../capture/readFlightData";
import type { CapturedAirframe } from "../types";
import type { Flow } from "./flow";
import { carried, force, found, moment, settings } from "./loads";

// The air on an aircraft whose tables were captured, as `FlightData::push`
// in crates/flight-data has it, line for line

/**
 * The leading-edge flaps start down at this angle, and go this far for each
 * radian past it, as `leadingEdgeFlaps` in `@aeronautic/controls` moves them
 */
const LEADING_FROM_RADIANS = (2 * Math.PI) / 180;
const LEADING_FOR_ALPHA = 1.4;

/** The tables where the aircraft now flies */
const row = new Float64Array(CHANNEL_COUNT);

/** Where a value is on an axis */
const place: AxisPlace = { step: 0, share: 0 };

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

  placeOnAxis(machs, mach, place);

  const machStep = place.step;
  const machShare = place.share;

  placeOnAxis(anglesOfAttackRadians, angleOfAttackRadians, place);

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
 * How far its leading-edge flaps are down: they go by themselves.
 * @param most As far as they go, radians, or 0 for none
 * @param angleOfAttackRadians The angle
 * @param flaps How far down the flaps are, 0 to 1
 * @returns 0 to 1
 * @hot
 * @internal
 */
export const leadingEdgeDown = (
  most: number,
  angleOfAttackRadians: number,
  flaps: number,
): number => {
  if (most <= 0) return 0;

  const past = Math.max(angleOfAttackRadians - LEADING_FROM_RADIANS, 0);

  return Math.min(Math.max((past * LEADING_FOR_ALPHA) / most + flaps, 0), 1);
};

/**
 * Add what its leading-edge flaps do, into `row`.
 * @param data The tables
 * @param angleOfAttackRadians The angle
 * @hot
 */
const addLeadingEdge = (data: FlightData, angleOfAttackRadians: number) => {
  const down = leadingEdgeDown(
    data.leadingEdgeFlapRadians,
    angleOfAttackRadians,
    settings.flaps,
  );

  if (down <= 0) return;

  row[CHANNEL.up] +=
    down * (row[CHANNEL.leadingUp] + down * row[CHANNEL.leadingSquareUp]);
  row[CHANNEL.aft] +=
    down * (row[CHANNEL.leadingAft] + down * row[CHANNEL.leadingSquareAft]);
  row[CHANNEL.noseUp] +=
    down *
    (row[CHANNEL.leadingNoseUp] + down * row[CHANNEL.leadingSquareNoseUp]);
};

/**
 * Add loads that `sumLoads` added up, at the Mach number `place` is on.
 * @param loads The sums
 * @param flow The air past it
 * @param slip The sine of its sideslip
 * @param pressure The dynamic pressure, times how much of them there is
 * @hot
 */
const addLoads = (
  loads: Float64Array,
  flow: Flow,
  slip: number,
  pressure: number,
) => {
  const low = LOAD.drag + place.step * DRAG_STRIDE;
  const high = low + DRAG_STRIDE;

  if (high >= loads.length) return;

  const { share } = place;
  const drag = loads[low] + (loads[high] - loads[low]) * share;
  const right = loads[low + 1] + (loads[high + 1] - loads[low + 1]) * share;
  const up = loads[low + 2] + (loads[high + 2] - loads[low + 2]) * share;
  const sine = pressure * Math.sin(flow.angleOfAttackRadians);
  const cosine = pressure * Math.cos(flow.angleOfAttackRadians);
  const across = pressure * slip;

  force[0] -= across * (loads[LOAD.side] + drag);
  force[1] += sine * (loads[LOAD.up] + drag);
  force[2] += cosine * drag;
  moment[0] += cosine * up - sine * loads[LOAD.upAft];
  moment[1] -= across * loads[LOAD.sideAft] + cosine * right;
  moment[2] += sine * loads[LOAD.upRight] + across * loads[LOAD.sideUp];
};

/**
 * How soon the roll that a sideslip makes levels off, as measured on the F-16:
 * up to the first of these angles of attack, and less and less until the
 * second, past which it is parted air that rolls it
 */
const SLIP_ROLL_LEVELS = 3.3;
const LEVELS_TO_RADIANS = Math.PI / 12;
const LEVELS_UNTIL_RADIANS = Math.PI / 6;

/**
 * How much of the roll of a small sideslip is left at a wider one.
 * @param slip The sine of its sideslip
 * @param angleOfAttackRadians Its angle of attack
 * @returns The share, 0 to 1
 * @hot
 */
const rollLeft = (slip: number, angleOfAttackRadians: number): number => {
  const share =
    (LEVELS_UNTIL_RADIANS - Math.abs(angleOfAttackRadians)) /
    (LEVELS_UNTIL_RADIANS - LEVELS_TO_RADIANS);

  return (
    1 / (1 + SLIP_ROLL_LEVELS * Math.min(Math.max(share, 0), 1) * slip * slip)
  );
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
  const { data, fromCaptured, liftSlopes, gearLoads } = airframe;
  const speed = flow.airspeedMetersPerSecond;
  const mass = (flow.densityKilogramsPerCubicMeter * speed) / 2;
  const slip = speed > 1e-3 ? -flow.right / speed : 0;
  const right = fromCaptured[0];
  const up = fromCaptured[1];
  const aft = fromCaptured[2];

  readRow(data, flow.mach, flow.angleOfAttackRadians);
  addLeadingEdge(data, flow.angleOfAttackRadians);
  row[CHANNEL.slipWingUp] *= rollLeft(slip, flow.angleOfAttackRadians);
  addSteady(data, slip, mass * speed, dirtySquareMeters);
  addTurning(flow, mass);
  placeOnAxis(data.machs, flow.mach, place);

  if (gearLoads) addLoads(gearLoads, flow, slip, mass * speed * settings.gear);
  if (carried.loads) addLoads(carried.loads, flow, slip, mass * speed);

  // The tables turn it about the mass they were captured with
  moment[0] -= up * force[2] - aft * force[1];
  moment[1] -= aft * force[0] - right * force[2];
  moment[2] -= right * force[1] - up * force[0];

  const slope = liftSlopes[place.step];

  found.slope =
    mass * speed * (slope + (liftSlopes[place.step + 1] - slope) * place.share);
};
