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

const HALVINGS = 20;
const NEWTON_STEPS = 6;

/** Johnson's fit in the rotor's own wake */
const WAKE_CLIMB = 0.373;
const WAKE_ALONG = 0.598;
const WAKE = 0.991;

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

/**
 * The air through a disc that lifts this much, by momentum. From a gentle
 * descent to one as fast as twice what it draws hovering it is in its own
 * wake, and Johnson's fit to measurements stands in.
 * @hot
 */
const throughDisc = (coefficient: number): number => {
  const way = coefficient < 0 ? -1 : 1;
  const climb = way * disc.through;
  const square = (INDUCED_LOSS * Math.abs(coefficient)) / 2;
  const hover = Math.sqrt(square);
  const along = disc.along * disc.along;
  const sinking = 2 * climb + 3 * hover;

  // Where it would be straight up or down, which is exact, and near elsewhere
  let through =
    sinking > 0
      ? climb / 2 + Math.sqrt((climb * climb) / 4 + square)
      : climb / 2 - Math.sqrt(Math.max((climb * climb) / 4 - square, 0));

  if (along + sinking * sinking < square) {
    through =
      climb *
      ((WAKE_CLIMB * climb * climb + WAKE_ALONG * along) / square - WAKE);
  } else {
    for (let step = 0; step < NEWTON_STEPS; step++) {
      const speed = Math.max(Math.sqrt(along + through * through), 1e-6);
      const drawn = square / speed;

      through -=
        (through - climb - drawn) /
        Math.max(1 + (drawn * through) / (speed * speed), 0.2);
    }
  }

  return way * through;
};

/** What it lifts, by halving between its blades and momentum. @hot */
const solveThrust = (): number => {
  let least = -MOST_BLADE_LOADING * disc.solidity;
  let most = -least;

  for (let step = 0; step < HALVINGS; step++) {
    const middle = (least + most) / 2;

    if (held(lifted(throughDisc(middle))) > middle) least = middle;
    else most = middle;
  }

  return (least + most) / 2;
};

/**
 * Work out what a rotor lifts with, the torque it takes and how it tilts.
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

  const thrust = solveThrust();
  const inflow = throughDisc(thrust);
  const drawn = inflow - disc.through;
  const square = disc.along * disc.along;
  // The angle the blades meet the air at, which goes on past their stall
  const angle = (6 * lifted(inflow)) / (disc.solidity * LIFT_SLOPE);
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
