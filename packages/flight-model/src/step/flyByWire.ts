import { STANDARD_GRAVITY } from "@aeronautic/core";
import { forces } from "../forces";
import { clamp } from "../regime";
import { STATE, STATE_STRIDE } from "../stateLayout";
import type { Aircraft } from "../types";
import { axes, flow } from "./flow";
import { ground, HARDEST_TURN } from "./ground";
import { force, found, moment } from "./loads";

/** The control system's gains, a second: how fast it takes an error out */
const TURN_GAIN = [6, 4, 8] as const;
const ANGLE_GAIN = 3;
const SIDESLIP_GAIN = 2;

/** Below this the path's own curve is not worth reading, m/s */
const SLOWEST = 25;

/** How fast the stick lifts the nose off the runway, and how it comes down */
const ROTATION = 0.2;
const LOWERING = 0.06;

/** With the gear down the full stick asks for no more, to land by hand */
const GEAR_DOWN_G = 2;

/** Slower than this on its wheels the pedals only steer, m/s */
const TAXI = 10;

/** How many steps what a control turns is kept: a sixtieth of a second */
const EFFECT_STEPS = 4;

/**
 * Which control turns the aircraft about each axis, and which way.
 * @internal
 */
export const CHANNELS = [STATE.pitch, STATE.yaw, STATE.roll] as const;

/** Nose right and right wing down are about -y and -z */
const SIGNS = [1, -1, -1] as const;

/**
 * What the controls are asked for: pitch, yaw and roll, -1 to 1.
 * @internal
 */
export const wanted = new Float64Array(3);

/**
 * What turned the aircraft before the controls were tried.
 * @internal
 */
export const baseMoment = new Float64Array(3);

/**
 * And the share of that the air and the engines had.
 * @internal
 */
export const airMoment = new Float64Array(3);

/**
 * What its own turn turns it by.
 * @internal
 */
export const gyroMoment = new Float64Array(3);

/**
 * What pushed on it then, and how much of a g that is.
 * @internal
 */
export const pushed = { right: 0, up: 0, aft: 0, loadFactor: 0 };

/** The turn asked for: nose up, nose right and right wing down */
const turn = { noseUp: 0, noseRight: 0, rightDown: 0 };

const trial = new Float64Array(STATE_STRIDE);

/**
 * Work out what a little more of each control turns, surfaces and nozzles
 * both, into the state.
 * @param aircraft The aircraft
 * @param state Every aircraft's state
 * @param at Where this one's starts
 * @hot
 */
const tryControls = (aircraft: Aircraft, state: Float64Array, at: number) => {
  for (let index = 0; index < STATE_STRIDE; index++) {
    trial[index] = state[at + index];
  }

  for (let axis = 0; axis < 3; axis++) {
    const channel = CHANNELS[axis];
    const now = trial[channel];
    const nudge = now > 0 ? -0.1 : 0.1;

    trial[channel] = now + nudge;
    forces(aircraft, flow, trial, 0);
    trial[channel] = now;
    if (axis === 0) {
      state[at + STATE.pitchLift] = (force[1] - pushed.up) / nudge;
    }
    state[at + STATE.effect + axis] =
      ((moment[axis] - airMoment[axis]) / nudge) * SIGNS[axis];
  }
};

/**
 * No faster toward an angle than its control can stop it there.
 * @param effect What the full control turns, newton metres
 * @param inertia What it turns
 * @param error How far there is to go, radians
 * @param gain How fast to take it out, a second
 * @returns Radians a second
 * @hot
 */
const braked = (
  effect: number,
  inertia: number,
  error: number,
  gain: number,
): number => {
  const most = Math.sqrt((Math.max(effect, 0) / inertia) * Math.abs(error));

  return clamp(gain * error, -most, most);
};

/**
 * How fast the nose should come up. The stick asks for g, turned into an
 * angle by how much a radian lifts and held to the limit. Let go, it holds
 * its path: the g that carries its weight across it. What a surface lifts as
 * it moves is no lift of the wing's, and is not chased.
 * @param aircraft The aircraft
 * @param stick The stick, -1 to 1
 * @param state Every aircraft's state
 * @param at Where this one's starts
 * @hot
 */
const askNose = (
  aircraft: Aircraft,
  stick: number,
  state: Float64Array,
  at: number,
) => {
  const { limits, massKilograms, inertiaKilogramSquareMeters } = aircraft;
  const { angleOfAttackRadians: alpha, airspeedMetersPerSecond } = flow;
  const level = axes[4];
  const moving = state[at + STATE.pitch] - state[at + STATE.trim];
  const loadFactor =
    pushed.loadFactor -
    (moving * state[at + STATE.pitchLift]) / (massKilograms * STANDARD_GRAVITY);
  const isGearDown = state[at + STATE.gear] > 0.5;
  const mostG = isGearDown
    ? Math.min(limits.maxLoadFactor, GEAR_DOWN_G)
    : limits.maxLoadFactor;
  const leastG = isGearDown
    ? Math.max(limits.minLoadFactor, 0)
    : limits.minLoadFactor;
  const asked = level + (stick >= 0 ? mostG - level : level - leastG) * stick;
  const perRadian = Math.max(
    found.slope / (massKilograms * STANDARD_GRAVITY),
    0.5,
  );
  const most = limits.maxAngleOfAttackRadians;
  const goal = clamp(alpha + (asked - loadFactor) / perRadian, -most / 2, most);
  const path = STANDARD_GRAVITY / Math.max(airspeedMetersPerSecond, SLOWEST);

  turn.noseUp =
    path * (loadFactor - level) +
    braked(
      state[at + STATE.effect],
      inertiaKilogramSquareMeters[0],
      goal - alpha,
      ANGLE_GAIN,
    );
};

/**
 * On its wheels: the stick aft lifts the nose at a steady rate, and let go
 * the nose comes down.
 * @param aircraft The aircraft
 * @param stick The stick, -1 to 1
 * @hot
 */
const askNoseOnGround = ({ limits }: Aircraft, stick: number) => {
  if (stick <= 0) {
    turn.noseUp = stick * ROTATION - LOWERING;

    return;
  }

  const above = -axes[7];
  const most = limits.maxAngleOfAttackRadians / 2;

  turn.noseUp = Math.min(stick * ROTATION, ANGLE_GAIN * (most - above));
};

/**
 * What the pedals need besides, on the wheels, for the turn that they ask for:
 * a jet whose nose the wind takes away runs straight without the pilot.
 * @param pedals The pedals, -1 to 1
 * @returns More pedals
 * @hot
 */
const holdStraight = (pedals: number): number => {
  const speed = -ground.speedAft;

  if (speed < TAXI) return 0;

  return clamp(pedals + (flow.turnY * speed) / HARDEST_TURN, -1, 1);
};

/**
 * How fast it should roll, about the way it is going, and yaw to take the
 * slip out.
 * @param aircraft The aircraft
 * @param stick The stick, -1 to 1
 * @param pedals The pedals, -1 to 1
 * @param effect What the full pedals turn
 * @hot
 */
const askRoll = (
  aircraft: Aircraft,
  stick: number,
  pedals: number,
  effect: number,
) => {
  const { limits, massKilograms, inertiaKilogramSquareMeters } = aircraft;
  const { angleOfAttackRadians: alpha, airspeedMetersPerSecond } = flow;
  const slipError = -pedals * limits.sideslipRadians - flow.sideslipRadians;
  const drift =
    (pushed.right / massKilograms - STANDARD_GRAVITY * axes[1]) /
    Math.max(airspeedMetersPerSecond, SLOWEST);

  turn.rightDown =
    stick *
    limits.rollRateRadiansPerSecond *
    (1 - 0.7 * clamp(alpha / limits.maxAngleOfAttackRadians, 0, 1));
  turn.noseRight =
    (turn.rightDown * Math.sin(alpha) +
      drift -
      braked(
        effect,
        inertiaKilogramSquareMeters[1],
        slipError,
        SIDESLIP_GAIN,
      )) /
    Math.max(Math.cos(alpha), 0.3);
};

/**
 * Turn what the pilot asks for into what each control has to do, surfaces and
 * nozzles between them: slow, that is mostly the nozzles.
 * @param aircraft The aircraft
 * @param state Every aircraft's state
 * @param at Where this one's starts
 * @hot
 * @internal
 */
export const flyByWire = (
  aircraft: Aircraft,
  state: Float64Array,
  at: number,
) => {
  const pitch = wanted[0];
  const yaw = wanted[1];
  const roll = wanted[2];
  const inertia = aircraft.inertiaKilogramSquareMeters;

  if (state[at + STATE.effectIn] <= 0) {
    state[at + STATE.effectIn] = EFFECT_STEPS;
    tryControls(aircraft, state, at);
  }

  state[at + STATE.effectIn] -= 1;

  const isRolling = ground.wheelsDown > 0;

  // With the nose wheel down there is nothing to hold but the runway
  const isDirect = isRolling && ground.hasNoseDown && pitch <= 0;

  if (isRolling) askNoseOnGround(aircraft, pitch);
  else askNose(aircraft, pitch, state, at);
  askRoll(aircraft, roll, yaw, state[at + STATE.effect + 1]);

  // To the body's axes: about y the nose goes left, about z the left wing
  // goes down
  wanted[0] = turn.noseUp - flow.turnX;
  wanted[1] = -turn.noseRight - flow.turnY;
  wanted[2] = -turn.rightDown - flow.turnZ;

  const least = 1e-3 * inertia[0];

  for (let axis = 0; axis < 3; axis++) {
    const needed =
      TURN_GAIN[axis] * wanted[axis] * inertia[axis] + gyroMoment[axis];
    const power =
      Math.max(state[at + STATE.effect + axis], least) * SIGNS[axis];

    wanted[axis] = clamp(
      state[at + CHANNELS[axis]] + (needed - baseMoment[axis]) / power,
      -1,
      1,
    );
  }

  if (isDirect) wanted[0] = pitch;

  if (isRolling) {
    wanted[1] = clamp(yaw + holdStraight(yaw), -1, 1);
    wanted[2] = roll;
  }
};
