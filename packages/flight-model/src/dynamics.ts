import {
  AIR_GAS_CONSTANT,
  speed_of_sound,
  standard_atmosphere,
} from "@aeronautic/core";
import { supersonic_share } from "./regime";
import { engine_thrust, no_thrust, type Thrust } from "./thrust";
import {
  MACH_STEP,
  MACH_STEPS,
  STRIP,
  STRIP_STRIDE,
  type Aircraft,
  type LiftingSurface,
} from "./types";

// One step of flight, on plain arrays
//
// Every aircraft's state is a run of numbers in one Float64Array, and so are
// its controls: a worker and the page can share them, and stepping a hundred
// aircraft allocates nothing
//
// The lift is worked out strip by strip, each in the air it meets: its own
// share of the aircraft's speed and turn. So a roll is damped because the wing
// going down meets the air at a greater angle, a sideslip lifts the swept wing
// it blows at, and a fin turns the nose back into the wind, with no derivative
// written anywhere. The moments are those forces times where they act
//
// The thrust acts at each nozzle, along where it points. The control system
// asks for a turn, works out how much each full control turns the aircraft
// now, surfaces and nozzles together, and gives what the two need between
// them: slow, that is mostly the nozzles

const G0 = 9.80665;

/** An aircraft's state, by offset */
export const STATE = {
  /** Where its centre of mass is, and how fast it goes, in the world */
  position: 0,
  velocity: 3,
  /** Its body's axes in the world, x y z w */
  attitude: 6,
  /** Its turn about its own axes, radians a second */
  turn: 10,
  /** Where the engines and the controls have got to */
  throttle: 13,
  pitch: 14,
  roll: 15,
  yaw: 16,
  flaps: 17,
  airbrake: 18,
  gear: 19,
  /**
   * How much each full control turns it, newton metres, nose up, nose right
   * and right wing down; and how many steps until that is worked out again
   */
  effect: 20,
  effectIn: 23,
} as const;

export const STATE_STRIDE = 24;

/** What an aircraft is told, by offset: as `FlightInput`'s own */
export const CONTROL = {
  throttle: 0,
  pitch: 1,
  roll: 2,
  yaw: 3,
  flaps: 4,
  airbrake: 5,
  gear: 6,
} as const;

export const CONTROL_STRIDE = 7;

/** What a step made of it, by offset */
export const RESULT = {
  airspeed: 0,
  angleOfAttack: 1,
  sideslip: 2,
  loadFactor: 3,
  lift: 4,
  drag: 5,
  thrust: 6,
  fuelFlow: 7,
  mach: 8,
  /** The moments about the body's axes, newton metres */
  moment: 9,
  /** And the share of them the nozzles make */
  nozzleMoment: 12,
} as const;

export const RESULT_STRIDE = 15;

/**
 * The day an aircraft flies in.
 */
export type Air = {
  /** How much warmer than the standard day, kelvin */
  temperatureOffsetK: number;

  /** In the world, metres a second */
  wind: [number, number, number];

  /** Where sea level is on the world's y */
  seaLevelY: number;
};

// The control system's gains, a second: how fast it takes an error out
const TURN_GAIN = [6, 4, 8] as const;
const ANGLE_GAIN = 3;
const SIDESLIP_GAIN = 2;

// Below this the path's own curve is not worth reading, m/s
const SLOWEST = 25;

// A flat plate broadside to the air, and a body
const PLATE_DRAG = 1.17;
const BODY_CROSSFLOW = 0.8;

// How far past its stall a surface goes on separating, radians
const STALL_WIDTH = 0.26;

// How many steps what a control turns is kept: a sixtieth of a second at most
const EFFECT_STEPS = 4;

// Each engine's thrust, worked out once a step
const thrusts: Thrust[] = [];

// Forces and moments in the body's axes, written by `forces`
const force = new Float64Array(3);
const moment = new Float64Array(3);
const nozzle_moment = new Float64Array(3);

// What `forces` was last given and found, for whoever asked
const found = { lift: 0, drag: 0, thrust: 0, fuel: 0, slope: 0 };

/**
 * One table at a Mach number.
 * @param table The table
 * @param mach The Mach number
 * @returns The value between its entries
 */
export const at_mach = (table: Float64Array, mach: number): number => {
  const along = Math.min(Math.max(mach / MACH_STEP, 0), MACH_STEPS - 1.001);
  const index = along | 0;
  const t = along - index;

  return table[index] * (1 - t) + table[index + 1] * t;
};

/**
 * A surface's normal force coefficient at one angle.
 *
 * Attached lift and the vortices' as wing-vapor has them, up to the stall.
 * Past it the attached part comes apart as Kirchhoff's flow does, and what
 * is left goes over to a plate's across the wind.
 * @param surface The surface
 * @param potential Its attached lift at this Mach number
 * @param vortex Its vortices'
 * @param sin The angle's sine, -1 to 1
 * @param cos And its cosine: negative with the air from behind
 * @returns C_N
 */
export const normal_force = (
  surface: LiftingSurface,
  potential: number,
  vortex: number,
  sin: number,
  cos: number,
): number => {
  const steep = Math.abs(sin);
  const alpha = cos > 0 ? Math.asin(Math.min(steep, 1)) : Math.PI / 2;

  const past = Math.min(
    Math.max((alpha - surface.stallRad) / STALL_WIDTH, 0),
    1,
  );
  const separated = past * past * (3 - 2 * past);
  const attached = 1 - separated;
  const kirchhoff = ((1 + Math.sqrt(attached)) / 2) ** 2;

  const whole =
    0.4 +
    0.6 *
      Math.min(
        Math.max(
          (surface.burstApexRad - alpha) /
            (surface.burstApexRad - surface.burstRad),
          0,
        ),
        1,
      );

  return (
    potential * sin * cos * kirchhoff +
    (vortex * whole * attached + PLATE_DRAG * separated) * sin * steep
  );
};

/**
 * Everything pushing on an aircraft, in its body's axes, but its weight. The
 * engines' thrust is read from `thrusts`.
 * @param aircraft The aircraft
 * @param u How fast the air comes past it, in its axes: x right, y up, z aft
 * @param v Up
 * @param w Aft
 * @param p Its turn about x, y and z, radians a second
 * @param q About y
 * @param r About z
 * @param state Its state, for its controls
 * @param at Where its state starts
 * @param air The air: its density and speed of sound
 */
const forces = (
  aircraft: Aircraft,
  u: number,
  v: number,
  w: number,
  p: number,
  q: number,
  r: number,
  state: Float64Array,
  at: number,
  air: { density: number; sound: number },
) => {
  const speed = Math.sqrt(u * u + v * v + w * w);
  const mach = speed / air.sound;
  const half = air.density / 2;
  const fast = supersonic_share(mach);

  // Where the lift acts along the chord: a quarter back, half past Mach one
  const centre = 0.25 + 0.22 * fast;

  const pitch = state[at + STATE.pitch];
  const roll = state[at + STATE.roll];
  const yaw = state[at + STATE.yaw];
  const flaps = state[at + STATE.flaps];

  let fx = 0;
  let fy = 0;
  let fz = 0;
  let mx = 0;
  let my = 0;
  let mz = 0;

  let wing_lift = 0;
  let slope = 0;

  for (const surface of aircraft.surfaces) {
    const { strips, areaM2: area_m2 } = surface;
    const potential = at_mach(surface.potential, mach);
    const vortex = at_mach(surface.vortex, mach);
    const suction = at_mach(surface.suction, mach);
    const washed = surface.downwash * wing_lift;

    if (surface.kind !== "fin") slope += potential * area_m2;

    let normal_sum = 0;

    for (let s = 0; s < strips.length; s += STRIP_STRIDE) {
      const x = strips[s + STRIP.x];
      const y = strips[s + STRIP.y];
      const chord = strips[s + STRIP.chord];
      const z = strips[s + STRIP.z] + centre * chord;
      const nx = strips[s + STRIP.nx];
      const ny = strips[s + STRIP.ny];

      // The air past this strip: the aircraft's, less the strip's own motion
      const ax = u - (q * z - r * y);
      const ay = v - (r * x - p * z);
      const aft = w - (p * y - q * x);

      const along = Math.max(Math.abs(aft), 1e-3);
      const across = ax * nx + ay * ny - washed * along;
      const square = across * across + aft * aft;
      const size = Math.sqrt(square) + 1e-9;

      // A swept wing the air blows at meets it squarer. Half of what simple
      // sweep theory says: the tips and the root undo the rest
      const outboard = strips[s + STRIP.outboard];
      const slip = Math.min(Math.max((-ax * outboard) / along, -0.5), 0.5);
      const swept = 1 + surface.sweepTan * slip;

      const pressure = half * square * area_m2 * strips[s + STRIP.area] * swept;

      const sin = across / size;
      const cos = aft / size;
      const base = normal_force(surface, potential, vortex, sin, cos);

      const turned =
        (strips[s + STRIP.pitch] * (1 - fast) +
          strips[s + STRIP.pitchFast] * fast) *
          pitch +
        (strips[s + STRIP.roll] * (1 - fast) +
          strips[s + STRIP.rollFast] * fast) *
          roll +
        (strips[s + STRIP.yaw] * (1 - fast) +
          strips[s + STRIP.yawFast] * fast) *
          yaw +
        (strips[s + STRIP.flap] * (1 - fast) +
          strips[s + STRIP.flapFast] * fast) *
          flaps;

      let normal = base * pressure;
      let axial =
        -suction * sin * sin * pressure * (Math.abs(sin) < 0.4 ? 1 : 0);
      let moved = 0;

      if (turned !== 0) {
        const st = Math.sin(turned);
        const ct = Math.cos(turned);

        moved =
          (normal_force(
            surface,
            potential,
            vortex,
            sin * ct + cos * st,
            cos * ct - sin * st,
          ) -
            base) *
          pressure;

        normal += moved;

        // The deflected part leans its own lift back
        axial += Math.abs(moved * st);
      }

      const sx = normal * nx;
      const sy = normal * ny;

      // The control's own lift acts further back than the wing's
      const lever =
        moved *
        chord *
        (0.5 + (strips[s + STRIP.controlAt] - 0.5) * fast - centre);

      fx += sx;
      fy += sy;
      fz += axial;
      mx += y * axial - z * sy - lever * ny;
      my += z * sx - x * axial + lever * nx;
      mz += x * sy - y * sx;

      normal_sum += normal;
    }

    if (surface.kind === "wing") {
      const wide = half * speed * speed * area_m2;

      wing_lift = wide > 1 ? normal_sum / wide : 0;
    }
  }

  // The body: friction and waves along the wind, and the wind across it
  const dirty =
    aircraft.gearDragM2 * state[at + STATE.gear] +
    aircraft.airbrakeDragM2 * state[at + STATE.airbrake] +
    aircraft.flapDragM2 * flaps;
  const parasite = half * speed * (at_mach(aircraft.dragAreaM2, mach) + dirty);

  const sideways =
    half * Math.abs(u) * u * aircraft.sideAreaM2 * BODY_CROSSFLOW;

  fx += parasite * u + sideways;
  fy += parasite * v;
  fz += parasite * w;
  my += aircraft.sideAreaAtM * sideways;

  // A long body turns broadside to the wind by itself, Munk's moment
  my -= 2 * half * aircraft.bodyVolumeM3 * 0.85 * u * w;

  const ax = fx;
  const ay = fy;
  const az = fz;

  let thrust = 0;
  let fuel = 0;

  nozzle_moment.fill(0);

  for (let index = 0; index < aircraft.engines.length; index++) {
    const engine = aircraft.engines[index];
    const made = thrusts[index];

    // Both axes share one round limit, as a real nozzle's do
    const length = Math.max(Math.sqrt(pitch * pitch + yaw * yaw), 1);
    const up = Math.sin((engine.vectorPitchRad * pitch) / length);
    const right = Math.sin((engine.vectorYawRad * yaw) / length);
    const back = Math.sqrt(Math.max(1 - up * up - right * right, 0));

    const gross = made.grossN;
    const [ex, ey, ez] = engine.at;

    const tx = -gross * right;
    const ty = -gross * up;
    const tz = -gross * back;

    fx += tx;
    fy += ty;
    fz += tz;

    nozzle_moment[0] += ey * tz - ez * ty;
    nozzle_moment[1] += ez * tx - ex * tz;
    nozzle_moment[2] += ex * ty - ey * tx;

    // The air it swallowed was going past: taken along the wind
    if (speed > 1e-3) {
      const ram = made.ramDragN / speed;

      fx += ram * u;
      fy += ram * v;
      fz += ram * w;
    }

    thrust += gross - made.ramDragN;
    fuel += made.fuelKgPerS;
  }

  force[0] = fx;
  force[1] = fy;
  force[2] = fz;
  moment[0] = mx + nozzle_moment[0];
  moment[1] = my + nozzle_moment[1];
  moment[2] = mz + nozzle_moment[2];

  // Across the wind and along it, of the air's own
  const drag = speed > 1e-3 ? (ax * u + ay * v + az * w) / speed : 0;
  const total = ax * ax + ay * ay + az * az;

  found.drag = drag;
  found.lift = Math.sqrt(Math.max(total - drag * drag, 0)) * Math.sign(ay || 1);
  found.thrust = thrust;
  found.fuel = fuel;
  found.slope = half * speed * speed * slope;
};

/**
 * Hold a number between two.
 * @param value The number
 * @param low The least
 * @param high The most
 * @returns It, held
 */
const clamp = (value: number, low: number, high: number): number =>
  Math.min(Math.max(value, low), high);

/**
 * Take a control toward where it is told, no faster than it can go.
 * @param now Where it is
 * @param goal Where it should be
 * @param step The most it moves
 * @returns Where it gets to
 */
const toward = (now: number, goal: number, step: number): number =>
  now + clamp(goal - now, -step, step);

const local_air = { density: 0, sound: 0 };
const wanted = new Float64Array(3);
const base_moment = new Float64Array(3);
const trial = new Float64Array(STATE_STRIDE);
const CHANNELS = [STATE.pitch, STATE.yaw, STATE.roll] as const;

/**
 * Fly one aircraft on by one step.
 *
 * Steps want to be short: a four-hundredth to a hundred-and-twentieth of a
 * second. `Simulation` cuts frames into them.
 * @param aircraft The aircraft
 * @param state Every aircraft's state, written in place
 * @param at Where this one's starts
 * @param controls Every aircraft's controls
 * @param from Where this one's start
 * @param results What came of it, written
 * @param to Where this one's go
 * @param air The day
 * @param delta_s How long the step is
 */
export const step_aircraft = (
  aircraft: Aircraft,
  state: Float64Array,
  at: number,
  controls: Float64Array,
  from: number,
  results: Float64Array,
  to: number,
  air: Air,
  delta_s: number,
) => {
  const altitude_m = state[at + 1] - air.seaLevelY;
  const standard = standard_atmosphere(altitude_m);
  const temperature_k = Math.max(
    standard.temperatureK + air.temperatureOffsetK,
    100,
  );

  local_air.density = standard.pressurePa / (AIR_GAS_CONSTANT * temperature_k);
  local_air.sound = speed_of_sound(temperature_k);

  // The body's axes in the world, from its attitude
  const qx = state[at + 6];
  const qy = state[at + 7];
  const qz = state[at + 8];
  const qw = state[at + 9];

  const xx = 1 - 2 * (qy * qy + qz * qz);
  const xy = 2 * (qx * qy + qw * qz);
  const xz = 2 * (qx * qz - qw * qy);
  const yx = 2 * (qx * qy - qw * qz);
  const yy = 1 - 2 * (qx * qx + qz * qz);
  const yz = 2 * (qy * qz + qw * qx);
  const zx = 2 * (qx * qz + qw * qy);
  const zy = 2 * (qy * qz - qw * qx);
  const zz = 1 - 2 * (qx * qx + qy * qy);

  // The air coming past it, in those axes
  const wx = air.wind[0] - state[at + 3];
  const wy = air.wind[1] - state[at + 4];
  const wz = air.wind[2] - state[at + 5];

  const u = wx * xx + wy * xy + wz * xz;
  const v = wx * yx + wy * yy + wz * yz;
  const w = wx * zx + wy * zy + wz * zz;

  const p = state[at + STATE.turn];
  const q = state[at + STATE.turn + 1];
  const r = state[at + STATE.turn + 2];

  const speed = Math.sqrt(u * u + v * v + w * w);
  const alpha = speed > 1e-3 ? Math.atan2(v, w) : 0;

  // From the right is toward -x, and positive
  const beta = speed > 1e-3 ? Math.asin(clamp(-u / speed, -1, 1)) : 0;

  const mass = aircraft.massKg;
  const inertia = aircraft.inertiaKgM2;

  for (let index = 0; index < aircraft.engines.length; index++) {
    engine_thrust(
      aircraft.engines[index],
      state[at + STATE.throttle],
      standard.pressurePa,
      temperature_k,
      speed,
      speed / local_air.sound,
      (thrusts[index] ??= no_thrust()),
    );
  }

  forces(aircraft, u, v, w, p, q, r, state, at, local_air);

  const load = force[1] / (mass * G0);

  // What the pilot asks for, as shares of the controls
  const stick_pitch = clamp(controls[from + CONTROL.pitch], -1, 1);
  const stick_roll = clamp(controls[from + CONTROL.roll], -1, 1);
  const pedals = clamp(controls[from + CONTROL.yaw], -1, 1);

  wanted[0] = stick_pitch;
  wanted[1] = pedals;
  wanted[2] = stick_roll;

  const force_x = force[0];
  const force_y = force[1];
  const force_z = force[2];

  base_moment.set(moment);

  const gyro_x = (inertia[2] - inertia[1]) * q * r;
  const gyro_y = (inertia[0] - inertia[2]) * r * p;
  const gyro_z = (inertia[1] - inertia[0]) * p * q;

  results[to + RESULT.airspeed] = speed;
  results[to + RESULT.angleOfAttack] = alpha;
  results[to + RESULT.sideslip] = beta;
  results[to + RESULT.loadFactor] = load;
  results[to + RESULT.lift] = found.lift;
  results[to + RESULT.drag] = found.drag;
  results[to + RESULT.thrust] = found.thrust;
  results[to + RESULT.fuelFlow] = found.fuel;
  results[to + RESULT.mach] = speed / local_air.sound;
  results.set(moment, to + RESULT.moment);
  results.set(nozzle_moment, to + RESULT.nozzleMoment);

  if (aircraft.control === "fly-by-wire") {
    const { limits } = aircraft;

    if (state[at + STATE.effectIn] <= 0) {
      state[at + STATE.effectIn] = EFFECT_STEPS;
      trial.set(state.subarray(at, at + STATE_STRIDE));

      // What a little more of each control turns, surfaces and nozzles both
      for (let axis = 0; axis < 3; axis++) {
        const channel = CHANNELS[axis];
        const now = trial[channel];
        const nudge = now > 0 ? -0.1 : 0.1;

        trial[channel] = now + nudge;
        forces(aircraft, u, v, w, p, q, r, trial, 0, local_air);
        trial[channel] = now;

        // Nose right and right wing down are about -y and -z
        state[at + STATE.effect + axis] =
          ((moment[axis] - base_moment[axis]) / nudge) * (axis === 0 ? 1 : -1);
      }
    }

    state[at + STATE.effectIn] -= 1;

    // No faster toward an angle than the controls can stop it there
    const braked = (axis: 0 | 1, wanted_rate: number, error: number) => {
      const most = Math.sqrt(
        (Math.max(state[at + STATE.effect + axis], 0) / inertia[axis]) *
          Math.abs(error),
      );

      return clamp(wanted_rate, -most, most);
    };

    const path = G0 / Math.max(speed, SLOWEST);

    // Let go, it holds its path: the g that carries its weight across it
    const level = yy;
    const asked =
      stick_pitch >= 0
        ? level + (limits.maxLoadFactor - level) * stick_pitch
        : level + (level - limits.minLoadFactor) * stick_pitch;

    // Turned into an angle by how much a radian lifts, and held to the limit
    const per_radian = Math.max(found.slope / (mass * G0), 0.5);
    const most = limits.maxAngleOfAttackRad;
    const goal = clamp(alpha + (asked - load) / per_radian, -most / 2, most);
    const rise = braked(0, ANGLE_GAIN * (goal - alpha), goal - alpha);

    const nose_up = path * (load - yy) + rise;
    const right_down =
      stick_roll *
      limits.rollRateRadPerS *
      (1 - 0.7 * clamp(alpha / most, 0, 1));

    // Rolled about the way it is going, and the slip taken out
    const slip_goal = -pedals * limits.sideslipRad;
    const drift = (force_x / mass - G0 * xy) / Math.max(speed, SLOWEST);
    const nose_right =
      (right_down * Math.sin(alpha) +
        drift -
        braked(1, SIDESLIP_GAIN * (slip_goal - beta), slip_goal - beta)) /
      Math.max(Math.cos(alpha), 0.3);

    // To the body's axes: about y the nose goes left, about z the left wing
    // goes down
    const turn_x = TURN_GAIN[0] * (nose_up - p) * inertia[0] + gyro_x;
    const turn_y = TURN_GAIN[1] * (-nose_right - q) * inertia[1] + gyro_y;
    const turn_z = TURN_GAIN[2] * (-right_down - r) * inertia[2] + gyro_z;

    const least = 1e-3 * inertia[0];
    const solve = (axis: 0 | 1 | 2, sign: number, needed: number) => {
      const power = Math.max(state[at + STATE.effect + axis], least) * sign;

      return clamp(
        state[at + CHANNELS[axis]] + (needed - base_moment[axis]) / power,
        -1,
        1,
      );
    };

    wanted[0] = solve(0, 1, turn_x);
    wanted[1] = solve(1, -1, turn_y);
    wanted[2] = solve(2, -1, turn_z);
  }

  // The turn first, then the attitude by the new turn; the speed, then the
  // place: energy neither creeps in nor out
  const px = p + ((base_moment[0] - gyro_x) / inertia[0]) * delta_s;
  const py = q + ((base_moment[1] - gyro_y) / inertia[1]) * delta_s;
  const pz = r + ((base_moment[2] - gyro_z) / inertia[2]) * delta_s;

  state[at + STATE.turn] = px;
  state[at + STATE.turn + 1] = py;
  state[at + STATE.turn + 2] = pz;

  const rate = Math.sqrt(px * px + py * py + pz * pz);
  const sine =
    rate > 1e-9 ? Math.sin((rate * delta_s) / 2) / rate : delta_s / 2;
  const cosine = Math.cos((rate * delta_s) / 2);
  const hx = px * sine;
  const hy = py * sine;
  const hz = pz * sine;

  const nx = qw * hx + qx * cosine + qy * hz - qz * hy;
  const ny = qw * hy + qy * cosine + qz * hx - qx * hz;
  const nz = qw * hz + qz * cosine + qx * hy - qy * hx;
  const nw = qw * cosine - qx * hx - qy * hy - qz * hz;
  const length = Math.sqrt(nx * nx + ny * ny + nz * nz + nw * nw);

  state[at + 6] = nx / length;
  state[at + 7] = ny / length;
  state[at + 8] = nz / length;
  state[at + 9] = nw / length;

  const push = delta_s / mass;

  state[at + 3] += (force_x * xx + force_y * yx + force_z * zx) * push;
  state[at + 4] +=
    (force_x * xy + force_y * yy + force_z * zy) * push - G0 * delta_s;
  state[at + 5] += (force_x * xz + force_y * yz + force_z * zz) * push;

  state[at] += state[at + 3] * delta_s;
  state[at + 1] += state[at + 4] * delta_s;
  state[at + 2] += state[at + 5] * delta_s;

  // The surfaces and nozzles go no faster than their actuators, the engines
  // than they spool
  const most = aircraft.controlRate * delta_s;

  for (let axis = 0; axis < 3; axis++) {
    const channel = at + CHANNELS[axis];

    state[channel] = toward(state[channel], wanted[axis], most);
  }

  state[at + STATE.throttle] +=
    (clamp(controls[from + CONTROL.throttle], 0, 1.1) -
      state[at + STATE.throttle]) *
    (1 - Math.exp(-delta_s / Math.max(aircraft.spoolS, 1e-3)));

  const slow = delta_s / 3;

  state[at + STATE.flaps] = toward(
    state[at + STATE.flaps],
    clamp(controls[from + CONTROL.flaps], 0, 1),
    slow,
  );
  state[at + STATE.airbrake] = toward(
    state[at + STATE.airbrake],
    clamp(controls[from + CONTROL.airbrake], 0, 1),
    delta_s,
  );
  state[at + STATE.gear] = toward(
    state[at + STATE.gear],
    clamp(controls[from + CONTROL.gear], 0, 1),
    slow,
  );
};
