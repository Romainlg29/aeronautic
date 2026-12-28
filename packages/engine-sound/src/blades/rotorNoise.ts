import {
  BLADE_HARMONICS,
  type BladeNoise,
  type BladeNoiseAir,
  type BladeNoiseDirection,
  type TurningBlades,
} from "./bladeNoiseTypes";
import { bladeRush } from "./bladeRush";

// A helicopter's rotor: Lowson and Ollerhead's harmonics, whose loads change
// round the turn. See docs/design/engine-sound.md, "Blades"

/** Where on the blade its force is, as a share of the radius */
const LOADED_RADIUS = 0.9;

/** The chart: Mach numbers, angles off the disc, and harmonics of the shaft */
const MACHS = [0.5, 0.6, 0.7, 0.9];
const DISC_DEGREES = [0, 10, 20, 40, 80];
const SHAFT_HARMONICS = [3, 10, 20, 50];

/** Decibels, by Mach number, then angle, then harmonic */
const CHART = new Float64Array([
  148, 139, 134, 128, 152, 144, 140, 134, 155, 148, 144.5, 138.5, 158, 152,
  147.5, 141.5, 158.5, 153, 149, 143.5,

  151, 144.5, 138.5, 131.5, 155.5, 149, 144, 137.5, 158.5, 152.5, 147.5, 142,
  160.5, 155, 150.5, 143.5, 161, 154.8, 150, 143.5,

  153.5, 151, 144, 135, 159, 155.5, 149, 141, 162.5, 157, 151.5, 144.5, 163.5,
  157.5, 152.5, 145.8, 162.5, 156, 150.8, 143.8,

  158.5, 163, 164, 162, 164.5, 169, 169.5, 165.5, 168, 171, 169.5, 162, 169.5,
  166.5, 161, 156, 165.5, 159, 154.5, 149.5,
]);

/** Under the slowest it falls as the sixth power of the speed */
const FALL_PER_DECADE = 60;

/** Which entry of a scale a value is past, and by how much of the next */
const place = { from: 0, share: 0 };

/** @hot */
const placeOn = (scale: readonly number[], value: number) => {
  let from = 0;

  while (from < scale.length - 2 && value > scale[from + 1]) from++;

  place.from = from;
  place.share = Math.min(
    Math.max((value - scale[from]) / (scale[from + 1] - scale[from]), 0),
    1,
  );
};

/** Harmonics are read on a logarithmic scale, along which they fall evenly */
const LOG_HARMONICS = SHAFT_HARMONICS.map((harmonic) => Math.log(harmonic));

const speedPlace = { from: 0, share: 0 };
const anglePlace = { from: 0, share: 0 };

/** The chart at one harmonic, between its four nearest curves. @hot */
const readCurves = (harmonic: number): number => {
  let level = 0;

  for (let corner = 0; corner < 4; corner++) {
    const speed = corner & 1;
    const angle = corner >> 1;
    const weight =
      (speed === 1 ? speedPlace.share : 1 - speedPlace.share) *
      (angle === 1 ? anglePlace.share : 1 - anglePlace.share);
    const curve =
      (speedPlace.from + speed) * DISC_DEGREES.length + anglePlace.from + angle;

    level += weight * CHART[curve * SHAFT_HARMONICS.length + harmonic];
  }

  return level;
};

/** @hot */
const readChart = (shaftHarmonic: number): number => {
  const log = Math.log(shaftHarmonic);

  placeOn(LOG_HARMONICS, log);

  const { from } = place;
  const low = readCurves(from);
  const slope =
    (readCurves(from + 1) - low) /
    (LOG_HARMONICS[from + 1] - LOG_HARMONICS[from]);

  // Past the chart the last stretch goes on, and before it the first does
  return low + slope * (log - LOG_HARMONICS[from]);
};

/**
 * Work out what a helicopter's rotor sounds like in one direction, one metre
 * from it.
 * @param rotor Its blades, and what they push with
 * @param air The air, and how fast it flies along its disc
 * @param direction Where it is heard from
 * @param target Where to write it
 * @returns `target`
 * @hot
 * @example
 * ```tsx
 * import { createBladeNoise, rotorNoise } from "@aeronautic/engine-sound/physics";
 *
 * // A UH-60's main rotor hovering, from under it and to a side
 * const noise = rotorNoise(
 *   {
 *     radiusMeters: 8.18,
 *     blades: 4,
 *     chordMeters: 0.53,
 *     rotorSpeedRadiansPerSecond: 27,
 *     thrustNewtons: 78_000,
 *     shaftPowerWatts: 1_200_000,
 *   },
 *   {
 *     densityKilogramsPerCubicMeter: 1.225,
 *     soundMetersPerSecond: 340,
 *     airspeedMetersPerSecond: 0,
 *   },
 *   { axisCosine: -0.5, flightCosine: 0 },
 *   createBladeNoise(),
 * );
 *
 * console.log(noise.harmonicDecibels[0]);
 * ```
 */
export const rotorNoise = (
  rotor: TurningBlades,
  air: BladeNoiseAir,
  direction: BladeNoiseDirection,
  target: BladeNoise,
): BladeNoise => {
  const sound = air.soundMetersPerSecond;
  const radius = LOADED_RADIUS * rotor.radiusMeters;
  const turning = rotor.rotorSpeedRadiansPerSecond;
  const thrust = Math.abs(rotor.thrustNewtons);

  bladeRush(rotor, air, direction, target);

  if (!(turning > 0) || !(thrust > 0)) {
    target.harmonicDecibels.fill(-Infinity);

    return target;
  }

  const flight = air.airspeedMetersPerSecond / sound;
  const mach =
    ((turning * radius) / sound + flight) /
    Math.max(1 - flight * direction.flightCosine, 0.1);
  const degrees =
    (Math.asin(Math.min(Math.abs(direction.axisCosine), 1)) * 180) / Math.PI;

  placeOn(MACHS, mach);
  speedPlace.from = place.from;
  speedPlace.share = place.share;
  placeOn(DISC_DEGREES, degrees);
  anglePlace.from = place.from;
  anglePlace.share = place.share;

  const slowed = Math.min(Math.log10(mach / MACHS[0]), 0) * FALL_PER_DECADE;
  const strength =
    20 * Math.log10(radius) +
    20 *
      Math.log10(
        thrust /
          (air.densityKilogramsPerCubicMeter *
            sound *
            sound *
            rotor.radiusMeters *
            rotor.radiusMeters),
      );

  for (let index = 0; index < BLADE_HARMONICS; index++) {
    target.harmonicDecibels[index] =
      strength + slowed + readChart((index + 1) * rotor.blades);
  }

  return target;
};
