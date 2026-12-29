import { STANDARD_GRAVITY } from "@aeronautic/core";
import { clamp } from "../regime";
import { STATE } from "../stateLayout";
import type { HelicopterRotors } from "../types";
import { axes, flow } from "./flow";
import { baseMoment, gyroMoment, wanted } from "./flyByWire";
import { ground } from "./ground";
import { mass } from "./loads";
import { disc } from "./rotors";

// A helicopter's control: the stick asks for angles
// See docs/design/flight-model.md, "A helicopter"

/** How fast it takes out an angle, and then a turn: a second */
const ANGLE_GAIN = 2;
const TURN_GAIN = 5;
const YAW_GAIN = 4;

/** From the slower of these speeds it turns as it banks: all of it at the other */
const HOVERING = 8;
const FLYING = 20;

/** Carrying less than this share of its weight it stands on its wheels */
const LIGHT = 0.7;

/** How long what pushes it aside is watched before it leans against it */
const LEAN_SECONDS = 1;

/** Let go it stops: how far it leans against each metre a second, and at most */
const STOPPING = 0.06;
const MOST_STOPPING = 0.15;

/** The stick let go, or nearly */
const CENTRED = 0.05;

/** How far over it should lean: aft and to the right, radians */
const lean = { aft: 0, right: 0 };

/** How much of an aeroplane it is, 0 hovering to 1 */
let flying = 0;

const turn = { noseUp: 0, noseRight: 0, rightDown: 0 };

/**
 * How far it should lean for the stick, past what holds it over one spot: the
 * tail rotor pushes it aside, and the disc rests off its shaft.
 * @hot
 */
const askLean = (
  { limits, turns }: HelicopterRotors,
  state: Float64Array,
  at: number,
  deltaSeconds: number,
) => {
  const thrust = Math.max(disc.main.thrustNewtons, 1);
  const near = Math.min(deltaSeconds / LEAN_SECONDS, 1);
  const aside = clamp((turns * disc.tail.thrustNewtons) / thrust, -0.2, 0.2);
  const aft = at + STATE.leanAft;
  const right = at + STATE.leanRight;

  state[aft] += (disc.aft - state[aft]) * near;
  state[right] += (disc.right + aside - state[right]) * near;
  lean.aft = wanted[0] * limits.pitchRadians - state[aft];
  lean.right = wanted[2] * limits.bankRadians - state[right];

  if (Math.abs(wanted[0]) < CENTRED) {
    lean.aft -=
      (1 - flying) *
      clamp(ground.speedAft * STOPPING, -MOST_STOPPING, MOST_STOPPING);
  }

  if (Math.abs(wanted[2]) < CENTRED) {
    lean.right -=
      (1 - flying) *
      clamp(ground.speedRight * STOPPING, -MOST_STOPPING, MOST_STOPPING);
  }
};

/**
 * How it should turn, about its body's axes, for the stick and the pedals.
 * @hot
 */
const askTurn = ({ limits }: HelicopterRotors) => {
  const pitch = Math.asin(clamp(-axes[7], -1, 1));
  const bank = Math.atan2(-axes[1], axes[4]);
  const speed = flow.airspeedMetersPerSecond;
  const around =
    wanted[1] * limits.yawRateRadiansPerSecond +
    flying *
      ((STANDARD_GRAVITY * Math.tan(clamp(bank, -1.2, 1.2))) /
        Math.max(speed, HOVERING) +
        flow.sideslipRadians);
  const cosine = Math.cos(bank);

  // Going round while banked is partly the nose coming up
  turn.noseUp =
    ANGLE_GAIN * (lean.aft - pitch) * cosine +
    around * Math.sin(bank) * Math.cos(pitch);
  turn.noseRight = around * cosine * Math.cos(pitch);
  turn.rightDown = ANGLE_GAIN * (lean.right - bank) - around * Math.sin(pitch);
};

/** The stick that leans the disc as far as the turn takes. @hot */
const moveStick = (rotors: HelicopterRotors) => {
  const { main, cyclicRadians, lagSeconds, hubNewtonMetersPerRadian } = rotors;
  const { inertia } = mass;
  const hold =
    Math.max(disc.main.thrustNewtons, 0) * main.at[1] +
    hubNewtonMetersPerRadian +
    1e-3 * inertia[0];
  const noseUp =
    TURN_GAIN * (turn.noseUp - flow.turnX) * inertia[0] +
    gyroMoment[0] -
    baseMoment[0];
  const leftDown =
    TURN_GAIN * (-turn.rightDown - flow.turnZ) * inertia[2] +
    gyroMoment[2] -
    baseMoment[2];

  // On from where the disc is, past what the wind and the body's turn do to it
  wanted[0] =
    (disc.aft + noseUp / hold - disc.blownAft + lagSeconds * flow.turnX) /
    cyclicRadians;
  wanted[2] =
    (disc.right - leftDown / hold - disc.blownRight - lagSeconds * flow.turnZ) /
    cyclicRadians;
};

/** The pedals, by what the tail's blades push with in still air. @hot */
const movePedals = (
  { tail }: HelicopterRotors,
  state: Float64Array,
  at: number,
) => {
  const { radiusMeters, blades, chordMeters } = tail.shape;
  const tip =
    state[at + STATE.rotorShare] *
    tail.rotorSpeedRadiansPerSecond *
    radiusMeters;
  const perRadian =
    flow.densityKilogramsPerCubicMeter *
    blades *
    chordMeters *
    radiusMeters *
    tip *
    tip;
  const range = (tail.mostCollectiveRadians - tail.leastCollectiveRadians) / 2;
  const noseLeft =
    YAW_GAIN * (-turn.noseRight - flow.turnY) * mass.inertia[1] +
    gyroMoment[1] -
    baseMoment[1];

  wanted[1] =
    state[at + STATE.yaw] -
    noseLeft / Math.max(perRadian * range * Math.abs(tail.at[2]), 1);
};

/**
 * Turn what the pilot asks for into the stick and the pedals that have the
 * helicopter hold it.
 * @param rotors Its rotors
 * @param state Every aircraft's state
 * @param at Where this one's starts
 * @param deltaSeconds How long the step is
 * @hot
 * @internal
 */
export const holdAttitude = (
  rotors: HelicopterRotors,
  state: Float64Array,
  at: number,
  deltaSeconds: number,
) => {
  flying = clamp(
    (flow.airspeedMetersPerSecond - HOVERING) / (FLYING - HOVERING),
    0,
    1,
  );

  askLean(rotors, state, at, deltaSeconds);
  askTurn(rotors);

  const isStanding =
    ground.wheelsDown > 0 &&
    disc.main.thrustNewtons < LIGHT * mass.kilograms * STANDARD_GRAVITY;

  if (!isStanding) moveStick(rotors);

  movePedals(rotors, state, at);

  for (let axis = 0; axis < 3; axis++) {
    wanted[axis] = clamp(wanted[axis], -1, 1);
  }
};
