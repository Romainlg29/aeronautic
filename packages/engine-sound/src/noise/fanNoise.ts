import type { EngineRun } from "../exhaust";

// How loud the fan is, one metre off: NASA's interim method (Heidmann 1975)
// See docs/design/engine-sound.md

/** What the method's levels are for: this warming, of this airflow. */
const REFERENCE_KELVIN = 0.555;
const REFERENCE_KILOGRAMS_PER_SECOND = 0.453;

/** A third octave's peak to the whole hiss: its spectrum's width. */
const HISS_WIDTH_DECIBELS = 9.3;

/** The hiss peaks at this many times the blades' passing. */
const HISS_PITCH = 2.5;

// What each duct sends which way, every ten degrees from dead ahead
const INLET_HISS = [
  -2, -1, 0, 0, 0, -2, -4.5, -7.5, -11, -15, -19.5, -25, -30.5, -36, -41.5, -47,
  -52.5, -58, -63.5,
];
const INLET_TONES = [
  -3, -1.5, 0, 0, 0, -1.2, -3.5, -6.8, -10.5, -14.5, -19, -23.5, -28, -32.5,
  -37, -41.5, -46, -50.5, -55,
];
const DISCHARGE_HISS = [
  -41.6, -37.3, -33, -28.7, -24.4, -20.1, -15.8, -11.5, -8, -5, -2.7, -1.2,
  -0.3, 0, -2, -6, -10, -15, -20,
];
const DISCHARGE_TONES = [
  -39, -35, -31, -27, -23, -19, -15, -11, -8, -5, -3, -1, 0, 0, -2, -5.5, -9,
  -13, -18,
];

/** What a fan sounds like in one direction, one metre from it. */
export type FanNoise = {
  /** The hiss of its blades in their own turbulence, and its peak */
  hissDecibels: number;
  hissHertz: number;

  /** The whine: its blades passing the vanes behind them */
  toneDecibels: number;
  bladeHertz: number;

  /** The buzz-saw: shocks off its blade tips, once they are supersonic */
  buzzDecibels: number;
};

/**
 * Read a table with an entry every ten degrees.
 * @hot
 */
const at = (table: readonly number[], degrees: number): number => {
  const place = Math.min(Math.max(degrees / 10, 0), 17.999);
  const index = Math.floor(place);

  return table[index] + (table[index + 1] - table[index]) * (place - index);
};

/** @hot */
const both = (first: number, second: number): number =>
  10 * Math.log10(10 ** (first / 10) + 10 ** (second / 10));

/**
 * A level climbing from 30 dB at Mach one to its peak, then falling: how each
 * third of the buzz-saw goes with the tips' Mach number.
 */
const BUZZ = [
  { peakMach: 1.146, peak: 76.5, last: 64.5 },
  { peakMach: 1.322, peak: 77.5, last: 68.5 },
  { peakMach: 1.61, peak: 71.2, last: 66.5 },
] as const;

/** @hot */
const buzzLevel = (tipMach: number): number => {
  if (tipMach <= 1) return -Infinity;

  let power = 0;

  for (const { peakMach, peak, last } of BUZZ) {
    const isClimbing = tipMach < peakMach;
    const share = isClimbing
      ? Math.log(tipMach) / Math.log(peakMach)
      : Math.log(tipMach / peakMach) / Math.log(2 / peakMach);
    const level = isClimbing
      ? 30 + (peak - 30) * share
      : peak + (last - peak) * share;

    power += 10 ** (level / 10);
  }

  return 10 * Math.log10(power);
};

/**
 * What a fan sounds like in one direction: out of its inlet ahead, and down
 * its duct behind.
 * @param run What the engine is doing
 * @param degrees The angle from dead ahead
 * @param target Where to write it
 * @returns The target
 * @hot
 * @example
 * ```tsx
 * import { Flight } from "@aeronautic/core";
 * import { resolveEngineSound } from "@aeronautic/engine-sound";
 * import {
 *   createEngineRun,
 *   createFanNoise,
 *   fanNoise,
 *   runEngine,
 * } from "@aeronautic/engine-sound/physics";
 *
 * const { values } = new Flight();
 * const engine = resolveEngineSound({}, "airliner");
 * const run = runEngine(engine, 0.3, values, createEngineRun());
 * const ahead = fanNoise(run, 45, createFanNoise());
 *
 * console.log(ahead.toneDecibels); // At a metre
 * ```
 */
export const fanNoise = (
  run: EngineRun,
  degrees: number,
  target: FanNoise,
): FanNoise => {
  if (!run.isRunning || run.fanStageRiseKelvin <= 0) {
    target.hissDecibels = -Infinity;
    target.toneDecibels = -Infinity;
    target.buzzDecibels = -Infinity;

    return target;
  }

  const work =
    20 * Math.log10(run.fanStageRiseKelvin / REFERENCE_KELVIN) +
    10 *
      Math.log10(
        run.massFlowKilogramsPerSecond / REFERENCE_KILOGRAMS_PER_SECOND,
      );
  const tipMach = run.fanTipMach;
  const built = 20 * Math.log10(Math.max(tipMach / run.fanSpeed, 1));
  const inletTones =
    built +
    Math.min(
      50 * Math.log10(Math.max(tipMach / 0.72, 1)),
      80 * Math.log10(Math.max(1 / run.fanSpeed, 1)),
    );
  const choking = 20 * Math.log10(Math.max(tipMach, 1));

  target.hissDecibels =
    work +
    HISS_WIDTH_DECIBELS +
    both(
      58.5 +
        built -
        20 * Math.log10(Math.max(tipMach / 0.9, 1)) +
        at(INLET_HISS, degrees),
      60 + built - choking + at(DISCHARGE_HISS, degrees),
    );
  target.toneDecibels =
    work +
    both(
      60.5 + inletTones + at(INLET_TONES, degrees),
      63 + built - choking + at(DISCHARGE_TONES, degrees),
    );
  target.buzzDecibels = work + buzzLevel(tipMach) + at(INLET_TONES, degrees);
  target.bladeHertz = run.bladeHertz;
  target.hissHertz = HISS_PITCH * run.bladeHertz;

  return target;
};

/**
 * Somewhere to write a fan's noise.
 * @returns A new one, silent
 * @example
 * ```tsx
 * import { createFanNoise } from "@aeronautic/engine-sound/physics";
 *
 * console.log(createFanNoise().toneDecibels); // -Infinity
 * ```
 */
export const createFanNoise = (): FanNoise => ({
  hissDecibels: -Infinity,
  hissHertz: 5000,
  toneDecibels: -Infinity,
  bladeHertz: 2000,
  buzzDecibels: -Infinity,
});
