import {
  PITCH_STATION,
  type BladeAir,
  type BladeLoads,
  type BladeShape,
} from "./bladeTypes";

// A helicopter's rotor flying along its disc: the blades' lift averaged round
// a turn, in closed form. See docs/design/propellers-and-rotors.md

const LIFT_SLOPE = 5.73;

/** What the wake's unevenness costs, over the least momentum allows */
const INDUCED_LOSS = 1.15;

/** The most the blades lift, as C_T over the solidity, before they stall */
const MOST_BLADE_LOADING = 0.15;

/** Bailey's drag of a rotor's section, by its angle: a constant, α and α² */
const DRAG = 0.0087;
const DRAG_PER_RADIAN = -0.0216;
const DRAG_PER_SQUARE_RADIAN = 0.4;

const HALVINGS = 30;

/** The inflow looked for, over the tip's speed */
const MOST_INFLOW = 0.4;

/** Faster than this over its tips' speed, the averages stop holding */
const FASTEST_ADVANCE = 0.5;

/**
 * What a rotor is told, and the air past it.
 * @internal
 */
export type RotorState = BladeAir & {
  /** The blades' mean pitch at three quarters of the radius, radians */
  collectiveRadians: number;

  rotorSpeedRadiansPerSecond: number;

  /** The air along the disc, metres a second */
  alongMetersPerSecond: number;

  /** And down through it, before the rotor draws any: a climb's */
  throughMetersPerSecond: number;
};

/**
 * What a rotor's blades do.
 * @internal
 */
export type RotorLoads = BladeLoads & {
  /** How fast it draws the air down through itself, metres a second */
  inducedMetersPerSecond: number;

  /** How far the disc tilts back from the shaft by itself, radians */
  flapBackRadians: number;
};

/** The rotor being worked out, over its tips' speed */
const disc = { solidity: 0, tipPitch: 0, twist: 0, along: 0, through: 0 };

/**
 * The thrust coefficient of blades with this much air through them.
 * @hot
 */
const lifted = (inflow: number): number => {
  const square = disc.along * disc.along;
  const root = disc.tipPitch + disc.twist;
  const lift =
    root * (1 / 3 + square / 2) - (disc.twist * (1 + square)) / 4 - inflow / 2;

  return ((disc.solidity * LIFT_SLOPE) / 2) * lift;
};

/** @hot */
const held = (coefficient: number): number => {
  const most = MOST_BLADE_LOADING * disc.solidity;

  return Math.min(Math.max(coefficient, -most), most);
};

/** How fast it draws air, by halving between lift and momentum. @hot */
const solveInflow = (): number => {
  let slowest = -MOST_INFLOW;
  let fastest = MOST_INFLOW;

  for (let step = 0; step < HALVINGS; step++) {
    const drawn = (slowest + fastest) / 2;
    const through = disc.through + drawn;
    const speed = Math.sqrt(disc.along * disc.along + through * through);
    const needed = (2 * drawn * speed) / INDUCED_LOSS;

    if (held(lifted(through)) > needed) slowest = drawn;
    else fastest = drawn;
  }

  return (slowest + fastest) / 2;
};

/**
 * Work out what a rotor lifts with, the torque it takes and how it tilts.
 * It holds from a climb to a gentle descent: not in its own wake, nor in
 * autorotation, where momentum does not say what it draws.
 * @param shape Its blades
 * @param state How it is pitched, turns and flies
 * @param target Where to write it
 * @returns `target`
 * @hot
 * @internal
 */
export const rotorLoads = (
  shape: BladeShape,
  state: RotorState,
  target: RotorLoads,
): RotorLoads => {
  const { radiusMeters: radius } = shape;
  const tipSpeed = state.rotorSpeedRadiansPerSecond * radius;

  target.thrustNewtons = 0;
  target.torqueNewtonMeters = 0;
  target.inducedMetersPerSecond = 0;
  target.flapBackRadians = 0;

  if (!(tipSpeed > 0)) return target;

  const pitch = state.collectiveRadians + shape.zeroLiftRadians;

  disc.solidity = (shape.blades * shape.chordMeters) / (Math.PI * radius);
  disc.twist = shape.twistRadians;
  disc.tipPitch = pitch - (1 - PITCH_STATION) * shape.twistRadians;
  disc.along = Math.min(state.alongMetersPerSecond / tipSpeed, FASTEST_ADVANCE);
  disc.through = state.throughMetersPerSecond / tipSpeed;

  const drawn = solveInflow();
  const inflow = disc.through + drawn;
  const thrust = held(lifted(inflow));
  const square = disc.along * disc.along;
  const angle = (6 * thrust) / (disc.solidity * LIFT_SLOPE);
  const drag =
    DRAG +
    DRAG_PER_RADIAN * Math.abs(angle) +
    DRAG_PER_SQUARE_RADIAN * angle * angle;
  const power =
    thrust * inflow + ((disc.solidity * drag) / 8) * (1 + 4.65 * square);
  const force =
    state.densityKilogramsPerCubicMeter *
    Math.PI *
    radius *
    radius *
    tipSpeed *
    tipSpeed;

  target.thrustNewtons = thrust * force;
  target.torqueNewtonMeters = power * force * radius;
  target.inducedMetersPerSecond = drawn * tipSpeed;
  target.flapBackRadians =
    (disc.along *
      ((8 / 3) * (disc.tipPitch + disc.twist) - 2 * disc.twist - 2 * inflow)) /
    (1 - square / 2);

  return target;
};
