import { GROUND, STATE, WHEEL } from "../stateLayout";
import type { Aircraft, AircraftWheel } from "../types";
import { axes } from "./flow";
import { force, moment } from "./loads";

// The wheels on the ground
// See docs/design/flight-model.md

/** What a wheel that is free to turn costs, over its load */
const ROLLING_FRICTION = 0.02;

/** How much of the tires' grip the anti-skid lets the brakes have */
const BRAKING_SHARE = 0.8;

/** Slower than this along the ground friction fades out, m/s */
const CREEP = 0.1;

/** Slipping by this share of its speed a tire holds sideways as well as it can */
const SLIPPING = 0.14;
const SLOWEST_SLIP = 0.7;

/**
 * A steered wheel asks for no harder a turn than this, m/s²
 * @internal
 */
export const HARDEST_TURN = 2;

/** Lying further over than this it is not on its wheels: the cosine */
const UPRIGHT = 0.3;

/** Past its travel a leg is this many times as stiff */
const BOTTOMED = 8;

/**
 * The ground under the aircraft being stepped, in its body's axes, and how it
 * stands on it.
 * @internal
 */
export const ground = {
  /** Whether there is any: a plane, its normal, right, up and aft */
  isThere: false,
  right: 0,
  up: 1,
  aft: 0,

  /** How high its mass is over it, metres */
  heightMeters: 0,

  /** How fast its mass goes along the body's axes, over the ground */
  speedRight: 0,
  speedUp: 0,
  speedAft: 0,

  wheelsDown: 0,

  /** Whether a wheel ahead of the mass carries anything */
  hasNoseDown: false,
};

/** One wheel where it touches, in the body's axes */
const touch = {
  x: 0,
  y: 0,
  z: 0,
  /** How fast that point goes: right, up and aft */
  right: 0,
  up: 0,
  aft: 0,
  load: 0,
};

/**
 * Read the ground under an aircraft, once its axes are read.
 * @param slot Its state, and what it is told
 * @hot
 * @internal
 */
export const readGround = ({
  state,
  at,
  controls,
  from,
}: {
  state: Float64Array;
  at: number;
  controls: Float64Array;
  from: number;
}) => {
  const x = controls[from + GROUND.normal];
  const y = controls[from + GROUND.normal + 1];
  const z = controls[from + GROUND.normal + 2];
  const velocityX = state[at + STATE.velocity];
  const velocityY = state[at + STATE.velocity + 1];
  const velocityZ = state[at + STATE.velocity + 2];

  ground.isThere = y > 0;
  ground.wheelsDown = 0;
  ground.hasNoseDown = false;
  ground.heightMeters = ground.isThere
    ? x * state[at] +
      y * state[at + 1] +
      z * state[at + 2] +
      controls[from + GROUND.constant]
    : Infinity;
  ground.right = x * axes[0] + y * axes[1] + z * axes[2];
  ground.up = x * axes[3] + y * axes[4] + z * axes[5];
  ground.aft = x * axes[6] + y * axes[7] + z * axes[8];
  ground.speedRight =
    velocityX * axes[0] + velocityY * axes[1] + velocityZ * axes[2];
  ground.speedUp =
    velocityX * axes[3] + velocityY * axes[4] + velocityZ * axes[5];
  ground.speedAft =
    velocityX * axes[6] + velocityY * axes[7] + velocityZ * axes[8];
};

/**
 * Press a wheel on the ground, into `touch`.
 * @param wheel The wheel
 * @param state Every aircraft's state
 * @param at Where this one's starts
 * @returns How far its leg has given, metres
 * @hot
 */
const press = (
  wheel: AircraftWheel,
  state: Float64Array,
  at: number,
): number => {
  const x = wheel.at[0];
  const y = wheel.at[1];
  const z = wheel.at[2];
  const high =
    ground.heightMeters + ground.right * x + ground.up * y + ground.aft * z;
  const given = wheel.standingMeters + wheel.radiusMeters - high;

  touch.load = 0;

  if (given <= 0) return 0;

  const turnX = state[at + STATE.turn];
  const turnY = state[at + STATE.turn + 1];
  const turnZ = state[at + STATE.turn + 2];

  touch.x = x - ground.right * high;
  touch.y = y - ground.up * high;
  touch.z = z - ground.aft * high;
  touch.right = ground.speedRight + turnY * touch.z - turnZ * touch.y;
  touch.up = ground.speedUp + turnZ * touch.x - turnX * touch.z;
  touch.aft = ground.speedAft + turnX * touch.y - turnY * touch.x;

  const sinking = -(
    touch.right * ground.right +
    touch.up * ground.up +
    touch.aft * ground.aft
  );
  const past = Math.max(given - wheel.travelMeters, 0);

  touch.load = Math.max(
    wheel.stiffnessNewtonsPerMeter * (given + past * BOTTOMED) +
      wheel.dampingNewtonSecondsPerMeter * sinking,
    0,
  );

  return given;
};

/**
 * Add a push where the wheel touches.
 * @param right Newtons right
 * @param up And up
 * @param aft And aft
 * @hot
 */
const pushThere = (right: number, up: number, aft: number) => {
  force[0] += right;
  force[1] += up;
  force[2] += aft;
  moment[0] += touch.y * aft - touch.z * up;
  moment[1] += touch.z * right - touch.x * aft;
  moment[2] += touch.x * up - touch.y * right;
};

/**
 * How far a wheel is steered: less the faster it goes, so that full pedals
 * never ask for a turn that would tip it over.
 * @param wheel The wheel
 * @param pedals The pedals, -1 to 1
 * @returns Radians, to the right
 * @hot
 */
const steer = (wheel: AircraftWheel, pedals: number): number => {
  if (wheel.steerRadians === 0) return 0;

  const speed = Math.abs(ground.speedAft);
  const most = (HARDEST_TURN * Math.abs(wheel.at[2])) / (speed * speed + 1);

  return pedals * Math.min(wheel.steerRadians, most);
};

/**
 * Add a wheel's load and what its tire holds with, along the ground and
 * across: both of them within its grip.
 * @param steered How far it is steered to the right
 * @param braking How hard it is braked, 0 to 1
 * @param grip The most the ground holds it with, over its load
 * @hot
 */
const hold = (steered: number, braking: number, grip: number) => {
  const { right: nx, up: ny, aft: nz } = ground;
  const { load } = touch;
  // Ahead along the ground is -z laid on it, and right of that is ahead × up
  const flat = Math.sqrt(Math.max(1 - nz * nz, 1e-6));
  const aheadX = (nx * nz) / flat;
  const aheadY = (ny * nz) / flat;
  const aheadZ = (nz * nz - 1) / flat;
  const sideX = aheadY * nz - aheadZ * ny;
  const sideY = aheadZ * nx - aheadX * nz;
  const sideZ = aheadX * ny - aheadY * nx;
  const sine = Math.sin(steered);
  const cosine = Math.cos(steered);
  const alongX = aheadX * cosine + sideX * sine;
  const alongY = aheadY * cosine + sideY * sine;
  const alongZ = aheadZ * cosine + sideZ * sine;
  const acrossX = sideX * cosine - aheadX * sine;
  const acrossY = sideY * cosine - aheadY * sine;
  const acrossZ = sideZ * cosine - aheadZ * sine;
  const along = touch.right * alongX + touch.up * alongY + touch.aft * alongZ;
  const across =
    touch.right * acrossX + touch.up * acrossY + touch.aft * acrossZ;

  const drag = Math.min(
    ROLLING_FRICTION + braking * BRAKING_SHARE * grip,
    grip,
  );
  const left = Math.sqrt(grip * grip - drag * drag);
  const slip = across / (SLIPPING * Math.max(Math.abs(along), SLOWEST_SLIP));
  const back = (-load * drag * along) / Math.max(Math.abs(along), CREEP);
  const sideways = -load * left * Math.min(Math.max(slip, -1), 1);

  pushThere(
    load * nx + back * alongX + sideways * acrossX,
    load * ny + back * alongY + sideways * acrossY,
    load * nz + back * alongZ + sideways * acrossZ,
  );
};

/**
 * Add what the ground does to an aircraft through its wheels, if they are
 * down, and write how each one stands.
 * @param aircraft The aircraft
 * @param slot Its state, and where its wheels' numbers go
 * @param grip The most the ground holds a tire with, over its load
 * @hot
 * @internal
 */
export const addWheels = (
  aircraft: Aircraft,
  slot: { state: Float64Array; at: number; results: Float64Array; to: number },
  grip: number,
) => {
  const { state, at, results, to } = slot;
  const { wheels } = aircraft;
  const canStand =
    ground.isThere && ground.up > UPRIGHT && state[at + STATE.gear] > 0.99;

  for (let index = 0; index < wheels.length; index++) {
    const wheel = wheels[index];
    const from = to + WHEEL.first + index * WHEEL.stride;
    const given = canStand ? press(wheel, state, at) : 0;

    results[from + WHEEL.load] = given > 0 ? touch.load : 0;
    results[from + WHEEL.travel] = given - wheel.standingMeters;

    if (given <= 0 || touch.load <= 0) continue;

    ground.wheelsDown += 1;
    if (wheel.at[2] < 0) ground.hasNoseDown = true;

    hold(
      steer(wheel, state[at + STATE.yaw]),
      wheel.hasBrake ? state[at + STATE.brake] : 0,
      grip,
    );
  }
};
