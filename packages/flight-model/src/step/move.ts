import { STANDARD_GRAVITY } from "@aeronautic/core";
import { clamp } from "../regime";
import { CONTROL, STATE } from "../stateLayout";
import type { Aircraft } from "../types";
import { axes, flow } from "./flow";
import { ground } from "./ground";
import { mass } from "./loads";
import { CHANNELS, baseMoment, gyroMoment, pushed, wanted } from "./flyByWire";

/** How long the pitch controls are held before that is where they rest */
const TRIM_SECONDS = 1;

/** The controls that go where they are told, and how long each takes */
const HANDLES = [
  { state: STATE.flaps, control: CONTROL.flaps, seconds: 3 },
  { state: STATE.airbrake, control: CONTROL.airbrake, seconds: 1 },
  { state: STATE.gear, control: CONTROL.gear, seconds: 3 },
  { state: STATE.brake, control: CONTROL.brake, seconds: 0.3 },
] as const;

/**
 * Take a control toward where it is told, no faster than it can go.
 * @param now Where it is
 * @param goal Where it should be
 * @param step The most it moves
 * @returns Where it gets to
 * @hot
 */
const toward = (now: number, goal: number, step: number): number =>
  now + clamp(goal - now, -step, step);

/**
 * Turn an attitude by a turn about its own axes.
 * @param state Every aircraft's state, the new turn in it
 * @param at Where this one's starts
 * @param deltaSeconds How long the step is
 * @hot
 */
const turnAttitude = (
  state: Float64Array,
  at: number,
  deltaSeconds: number,
) => {
  const turnX = state[at + STATE.turn];
  const turnY = state[at + STATE.turn + 1];
  const turnZ = state[at + STATE.turn + 2];
  const rate = Math.sqrt(turnX * turnX + turnY * turnY + turnZ * turnZ);
  const half = (rate * deltaSeconds) / 2;
  const sine = rate > 1e-9 ? Math.sin(half) / rate : deltaSeconds / 2;
  const cosine = Math.cos(half);
  const hx = turnX * sine;
  const hy = turnY * sine;
  const hz = turnZ * sine;
  const from = at + STATE.attitude;
  const qx = state[from];
  const qy = state[from + 1];
  const qz = state[from + 2];
  const qw = state[from + 3];
  const nx = qw * hx + qx * cosine + qy * hz - qz * hy;
  const ny = qw * hy + qy * cosine + qz * hx - qx * hz;
  const nz = qw * hz + qz * cosine + qx * hy - qy * hx;
  const nw = qw * cosine - qx * hx - qy * hy - qz * hz;
  const length = Math.sqrt(nx * nx + ny * ny + nz * nz + nw * nw);

  state[from] = nx / length;
  state[from + 1] = ny / length;
  state[from + 2] = nz / length;
  state[from + 3] = nw / length;
};

/** How its clean middle is pulled along the body's axes, m/s² */
const swing = new Float64Array(3);

/**
 * With stores on, the middle of its mass flies as it is pushed, and the clean
 * aircraft's swings round it: what that adds, into `swing`.
 * @hot
 */
const swingRound = () => {
  const { inertia, offset } = mass;
  const x = flow.turnX;
  const y = flow.turnY;
  const z = flow.turnZ;
  const right = offset[0];
  const up = offset[1];
  const aft = offset[2];
  const fasterX = (baseMoment[0] - gyroMoment[0]) / inertia[0];
  const fasterY = (baseMoment[1] - gyroMoment[1]) / inertia[1];
  const fasterZ = (baseMoment[2] - gyroMoment[2]) / inertia[2];
  const along = x * right + y * up + z * aft;
  const square = x * x + y * y + z * z;

  swing[0] = square * right - along * x - (fasterY * aft - fasterZ * up);
  swing[1] = square * up - along * y - (fasterZ * right - fasterX * aft);
  swing[2] = square * aft - along * z - (fasterX * up - fasterY * right);
};

/**
 * Move an aircraft by what pushes and turns it. The turn first, then the
 * attitude by the new turn; the speed, then the place: energy neither creeps
 * in nor out.
 * @param state Every aircraft's state
 * @param at Where this one's starts
 * @param deltaSeconds How long the step is
 * @hot
 * @internal
 */
export const moveAircraft = (
  state: Float64Array,
  at: number,
  deltaSeconds: number,
) => {
  const { inertia } = mass;
  let right = pushed.right / mass.kilograms;
  let up = pushed.up / mass.kilograms;
  let aft = pushed.aft / mass.kilograms;

  if (mass.isOffset) {
    swingRound();
    right += swing[0];
    up += swing[1];
    aft += swing[2];
  }

  state[at + STATE.turn] = flow.turnX;
  state[at + STATE.turn + 1] = flow.turnY;
  state[at + STATE.turn + 2] = flow.turnZ;

  for (let axis = 0; axis < 3; axis++) {
    state[at + STATE.turn + axis] +=
      ((baseMoment[axis] - gyroMoment[axis]) / inertia[axis]) * deltaSeconds;
  }

  turnAttitude(state, at, deltaSeconds);
  state[at + STATE.velocity + 1] -= STANDARD_GRAVITY * deltaSeconds;

  for (let axis = 0; axis < 3; axis++) {
    const velocity = at + STATE.velocity + axis;

    state[velocity] +=
      (right * axes[axis] + up * axes[3 + axis] + aft * axes[6 + axis]) *
      deltaSeconds;
    state[at + axis] += state[velocity] * deltaSeconds;
  }
};

/**
 * Move its controls: the surfaces and nozzles no faster than their actuators,
 * the engines than they spool.
 * @param aircraft The aircraft
 * @param slot Its state, and what it is told
 * @param deltaSeconds How long the step is
 * @hot
 * @internal
 */
export const moveControls = (
  aircraft: Aircraft,
  slot: {
    state: Float64Array;
    at: number;
    controls: Float64Array;
    from: number;
  },
  deltaSeconds: number,
) => {
  const { state, at, controls, from } = slot;
  const most = aircraft.controlRate * deltaSeconds;

  for (let axis = 0; axis < 3; axis++) {
    const channel = at + CHANNELS[axis];

    state[channel] = toward(state[channel], wanted[axis], most);
  }

  state[at + STATE.trim] +=
    (state[at + STATE.pitch] - state[at + STATE.trim]) *
    Math.min(deltaSeconds / TRIM_SECONDS, 1);

  const throttle = at + STATE.throttle;
  // A helicopter's is the lever, which a dead engine leaves where it is
  const isHeld = mass.fuelKilograms > 0 || aircraft.rotors !== null;
  const spooled =
    1 - Math.exp(-deltaSeconds / Math.max(aircraft.spoolSeconds, 1e-3));

  state[throttle] +=
    ((isHeld ? clamp(controls[from + CONTROL.throttle], 0, 1.1) : 0) -
      state[throttle]) *
    spooled;

  for (let index = 0; index < HANDLES.length; index++) {
    const handle = HANDLES[index];

    // The gear does not come up with the aircraft's weight on it
    if (handle.state === STATE.gear && ground.wheelsDown > 0) continue;

    state[at + handle.state] = toward(
      state[at + handle.state],
      clamp(controls[from + handle.control], 0, 1),
      deltaSeconds / handle.seconds,
    );
  }
};
