import { PITCH_STATION } from "@aeronautic/core";
import { sectionLoads, type SectionLoads } from "./bladeSection";
import { type BladeAir, type BladeLoads, type BladeShape } from "./bladeTypes";

// A propeller flying along its own axis: blade elements, each in the air that
// momentum says it draws. See docs/design/propellers-and-rotors.md

/** Rings the disc is cut into, and halvings to find what each draws */
const RINGS = 16;
const HALVINGS = 30;

/** The fastest a ring draws air, over its own speed round */
const FASTEST_DRAWN = 1.2;
const FASTEST_PUSHED_BACK = 0.6;

/**
 * What a propeller is told, and how fast it flies.
 * @internal
 */
export type PropellerState = BladeAir & {
  /** The blades' pitch at three quarters of the radius, radians */
  bladePitchRadians: number;

  /** How fast the shaft turns */
  rotorSpeedRadiansPerSecond: number;

  /** Along its axis, metres a second */
  airspeedMetersPerSecond: number;
};

/** The ring being worked out: what is known of it, then what is found */
const ring = {
  radiusMeters: 0,
  pitchRadians: 0,
  speedMetersPerSecond: 0,

  /** Half the blades over the way left to the tip: Prandtl's loss */
  tip: 0,

  /** Half the density by the blades' chords */
  loading: 0,
  airspeedMetersPerSecond: 0,
  densityKilogramsPerCubicMeter: 0,
  soundMetersPerSecond: 0,

  thrustPerMeter: 0,
  torquePerMeter: 0,
};

const section: SectionLoads = { lift: 0, drag: 0 };

/**
 * Work out the ring as if it drew air at a speed.
 * @param drawn How fast, metres a second
 * @returns What its blades lift over what that air's momentum needs
 * @hot
 */
const tryRing = (drawn: number): number => {
  const through = ring.airspeedMetersPerSecond + drawn;
  const around = ring.speedMetersPerSecond;

  // The air is pushed square to its own path, so it swirls as it is drawn
  const past =
    (around + Math.sqrt(Math.max(around * around - 4 * drawn * through, 0))) /
    2;
  const speed = Math.sqrt(through * through + past * past);
  const sine = through / Math.max(speed, 1e-9);
  const cosine = past / Math.max(speed, 1e-9);

  sectionLoads(
    ring.pitchRadians - Math.atan2(through, past),
    speed / ring.soundMetersPerSecond,
    section,
  );

  const pressure = ring.loading * speed * speed;
  const kept =
    (2 / Math.PI) *
    Math.acos(Math.exp(-ring.tip / Math.max(Math.abs(sine), 1e-3)));

  ring.thrustPerMeter =
    pressure * (section.lift * cosine - section.drag * sine);
  ring.torquePerMeter =
    pressure *
    (section.lift * sine + section.drag * cosine) *
    ring.radiusMeters;

  return (
    pressure * section.lift * cosine -
    4 *
      Math.PI *
      ring.radiusMeters *
      ring.densityKilogramsPerCubicMeter *
      kept *
      Math.abs(through) *
      drawn
  );
};

/** Find how fast the ring draws air, by halving, and leave its loads. @hot */
const solveRing = () => {
  let slowest = -FASTEST_PUSHED_BACK * ring.speedMetersPerSecond;
  let fastest = FASTEST_DRAWN * ring.speedMetersPerSecond;

  for (let step = 0; step < HALVINGS; step++) {
    const middle = (slowest + fastest) / 2;

    if (tryRing(middle) > 0) slowest = middle;
    else fastest = middle;
  }

  tryRing((slowest + fastest) / 2);
};

/**
 * Work out what a propeller pulls with, and the torque that takes.
 * @param shape Its blades
 * @param state How it turns and flies
 * @param target Where to write it
 * @returns `target`
 * @hot
 * @internal
 */
export const propellerLoads = (
  shape: BladeShape,
  state: PropellerState,
  target: BladeLoads,
): BladeLoads => {
  const { radiusMeters: radius, blades } = shape;
  const width = (radius - shape.rootMeters) / RINGS;

  target.thrustNewtons = 0;
  target.torqueNewtonMeters = 0;

  if (!(state.rotorSpeedRadiansPerSecond > 0) || !(width > 0)) return target;

  ring.loading =
    0.5 * state.densityKilogramsPerCubicMeter * blades * shape.chordMeters;
  ring.airspeedMetersPerSecond = state.airspeedMetersPerSecond;
  ring.densityKilogramsPerCubicMeter = state.densityKilogramsPerCubicMeter;
  ring.soundMetersPerSecond = state.soundMetersPerSecond;

  const untwisted = state.bladePitchRadians + shape.zeroLiftRadians;
  const twistPerMeter = shape.twistRadians / (radius - shape.rootMeters);

  for (let index = 0; index < RINGS; index++) {
    const at = shape.rootMeters + (index + 0.5) * width;

    ring.radiusMeters = at;
    ring.speedMetersPerSecond = at * state.rotorSpeedRadiansPerSecond;
    ring.pitchRadians =
      untwisted + twistPerMeter * (PITCH_STATION * radius - at);
    ring.tip = (blades / 2) * ((radius - at) / at);
    solveRing();
    target.thrustNewtons += ring.thrustPerMeter * width;
    target.torqueNewtonMeters += ring.torquePerMeter * width;
  }

  return target;
};
