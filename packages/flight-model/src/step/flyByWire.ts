import { STANDARD_GRAVITY } from "@aeronautic/core";
import { forces } from "../forces";
import { clamp } from "../regime";
import { STATE, STATE_STRIDE } from "../stateLayout";
import type { Aircraft } from "../types";
import { axes, flow } from "./flow";
import { found, moment } from "./loads";

/** The control system's gains, a second: how fast it takes an error out */
const TURN_GAIN = [6, 4, 8] as const;
const ANGLE_GAIN = 3;
const SIDESLIP_GAIN = 2;

/** Below this the path's own curve is not worth reading, m/s */
const SLOWEST = 25;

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
    state[at + STATE.effect + axis] =
      ((moment[axis] - baseMoment[axis]) / nudge) * SIGNS[axis];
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
 * its path: the g that carries its weight across it.
 * @param aircraft The aircraft
 * @param stick The stick, -1 to 1
 * @param effect What the full control turns
 * @hot
 */
const askNose = (aircraft: Aircraft, stick: number, effect: number) => {
  const { limits, massKilograms, inertiaKilogramSquareMeters } = aircraft;
  const { angleOfAttackRadians: alpha, airspeedMetersPerSecond } = flow;
  const level = axes[4];
  const asked =
    stick >= 0
      ? level + (limits.maxLoadFactor - level) * stick
      : level + (level - limits.minLoadFactor) * stick;
  const perRadian = Math.max(
    found.slope / (massKilograms * STANDARD_GRAVITY),
    0.5,
  );
  const most = limits.maxAngleOfAttackRadians;
  const goal = clamp(
    alpha + (asked - pushed.loadFactor) / perRadian,
    -most / 2,
    most,
  );
  const path = STANDARD_GRAVITY / Math.max(airspeedMetersPerSecond, SLOWEST);

  turn.noseUp =
    path * (pushed.loadFactor - level) +
    braked(effect, inertiaKilogramSquareMeters[0], goal - alpha, ANGLE_GAIN);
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
  askNose(aircraft, pitch, state[at + STATE.effect]);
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
};
