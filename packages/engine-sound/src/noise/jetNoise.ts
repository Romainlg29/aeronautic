import type { EngineAir, EngineRun } from "../exhaust";

// How loud the jet is, and at what pitch, one metre off: NASA's method for
// mixing and shock noise (Stone and Montegani 1980)
// See docs/design/engine-sound.md

const SEA_LEVEL_DENSITY = 1.225;
const SEA_LEVEL_SOUND = 340.3;

/** How fast eddies are carried, of the jet's speed over the air, and spread. */
const EDDY_CONVECTION = 0.62;
const SHOCK_CONVECTION = 0.7;
const CONVECTION_SPREAD = 0.2 ** 2;

/**
 * The most of a jet's power that becomes sound, as rockets are measured
 * (NASA SP-8072: half a percent)
 */
const MOST_EFFICIENCY = 0.005;

/** The threshold of hearing's intensity, watts per square metre. */
const REFERENCE_INTENSITY = 1e-12;

/** What a jet sounds like in one direction, one metre from it. */
export type JetNoise = {
  /** The roar's level, and its peak in third octaves */
  mixingDecibels: number;
  mixingHertz: number;

  /**
   * How much of its power comes from the large eddies rather than the fine
   * ones, 0 to 1, and how much of that crackles
   */
  largeShare: number;
  crackleShare: number;

  /** The shocks' level and peak. -Infinity with none */
  shockDecibels: number;
  shockHertz: number;
};

/** Hermite between two edges. @hot */
const smoothstep = (low: number, high: number, value: number): number => {
  const share = Math.min(Math.max((value - low) / (high - low), 0), 1);

  return share * share * (3 - 2 * share);
};

/** @hot */
const decibels = (ratio: number): number =>
  ratio > 0 ? 10 * Math.log10(ratio) : -Infinity;

/**
 * How much source convection takes from the sound, over what it is square to
 * the jet: the squared term of Ffowcs Williams' factor.
 * @hot
 */
const convection = (mach: number, cosine: number): number =>
  (1 + mach * cosine) ** 2 + CONVECTION_SPREAD * mach * mach;

/**
 * The mean over every direction of what convection gives the sound, so that a
 * level square to the jet can be had from its power.
 * @hot
 */
const meanConvection = (mach: number): number => {
  if (mach < 1e-3) return 1;

  const spread = CONVECTION_SPREAD * mach * mach;
  const ahead = 1 + mach;
  const astern = 1 - mach;

  return (
    (ahead / Math.sqrt(ahead * ahead + spread) -
      astern / Math.sqrt(astern * astern + spread)) /
    (2 * mach * spread)
  );
};

/**
 * What the aircraft's own motion does to its sound: louder ahead of it.
 * @hot
 */
const motionDecibels = (mach: number, cosine: number): number =>
  -5 * Math.log10((1 - mach * cosine) ** 2 + CONVECTION_SPREAD * mach * mach);

/**
 * The air's say in it: thin air carries less.
 * @hot
 */
const airDecibels = (air: EngineAir): number =>
  decibels(
    (air.densityKilogramsPerCubicMeter / SEA_LEVEL_DENSITY) ** 2 *
      (air.soundMetersPerSecond / SEA_LEVEL_SOUND) ** 4,
  );

/**
 * The roar's level square to the jet, held under what its power allows.
 * @hot
 */
const squareDecibels = (run: EngineRun, air: EngineAir): number => {
  const speed = run.jetMetersPerSecond;
  const sound = air.soundMetersPerSecond;
  const relative = Math.max(1 - air.airspeedMetersPerSecond / speed, 0);

  // Flying, the jet shears against air already moving with it
  const velocity = (speed * relative ** (2 / 3)) / sound;

  if (velocity <= 0) return -Infinity;

  const steep = velocity ** 3.5;
  const exponent = (3 * steep) / (0.6 + steep) - 1;
  const level =
    141 +
    airDecibels(air) +
    decibels(run.jetAreaSquareMeters) +
    exponent *
      decibels(
        run.jetKilogramsPerCubicMeter / air.densityKilogramsPerCubicMeter,
      ) +
    7.5 * decibels(velocity);

  // The power is what is left once convection has turned it aft
  const mean = meanConvection((EDDY_CONVECTION * speed * relative) / sound);
  const watts = 0.5 * run.massFlowKilogramsPerSecond * speed * speed;
  const most = decibels(
    (MOST_EFFICIENCY * watts) / (4 * Math.PI * REFERENCE_INTENSITY * mean),
  );

  return -decibels(10 ** (-level / 10) + 10 ** (-most / 10));
};

/**
 * The roar: the jet's eddies mixing with the air.
 * @hot
 */
const writeMixing = (
  run: EngineRun,
  air: EngineAir,
  cosine: number,
  target: JetNoise,
) => {
  const sound = air.soundMetersPerSecond;
  const speed = run.jetMetersPerSecond;
  const relative = Math.max(speed - air.airspeedMetersPerSecond, 0);
  const degrees = (Math.acos(cosine) * 180) / Math.PI;

  // A faster jet's spectra are a slower one's from further aft
  const effective = degrees * (speed / sound) ** 0.1;
  const astern = Math.max(effective - 110, 0);
  const effectiveCosine = Math.cos((Math.min(effective, 180) * Math.PI) / 180);
  const diameter = Math.sqrt((4 * run.jetAreaSquareMeters) / Math.PI);
  const heat =
    (run.jetKelvin / air.temperatureKelvin) ** (0.4 * (1 + effectiveCosine));

  target.mixingDecibels =
    squareDecibels(run, air) -
    7.5 *
      2 *
      Math.log10(convection((EDDY_CONVECTION * relative) / sound, cosine)) +
    motionDecibels(air.mach, cosine) -
    0.05 * astern;

  // The peak's Strouhal number falls a decade from abeam to dead astern
  target.mixingHertz =
    (10 ** (-astern / 85) * Math.max(relative, 1)) /
    Math.max(diameter * heat, 1e-3);

  target.largeShare = smoothstep(100, 140, effective);
  target.crackleShare = smoothstep(1.3, 3, relative / sound);
};

/**
 * The shocks' noise: eddies through the cells of a jet off the air's pressure.
 * @hot
 */
const writeShock = (
  run: EngineRun,
  air: EngineAir,
  cosine: number,
  target: JetNoise,
) => {
  const strength = (run.jetMach ** 2 - run.exitMach ** 2) ** 2;

  if (run.jetMach <= 1 || strength < 1e-4) {
    target.shockDecibels = -Infinity;

    return;
  }

  const diameter = Math.sqrt((4 * run.jetAreaSquareMeters) / Math.PI);
  const eddies = SHOCK_CONVECTION * run.jetMetersPerSecond;
  const spacing = diameter * Math.sqrt(run.jetMach ** 2 - 1);

  target.shockDecibels =
    162 +
    airDecibels(air) +
    decibels(run.jetAreaSquareMeters) +
    decibels(strength / (1 + strength)) +
    motionDecibels(air.mach, cosine);
  target.shockHertz =
    eddies /
    (Math.max(spacing, 0.05 * diameter) *
      Math.sqrt(convection(eddies / air.soundMetersPerSecond, cosine)));
};

/**
 * What a jet sounds like in one direction.
 * @param run What the engine is doing
 * @param air The air it runs in
 * @param cosine The cosine of the angle from dead ahead
 * @param target Where to write it
 * @returns The target
 * @hot
 * @example
 * ```tsx
 * import { Flight } from "@aeronautic/core";
 * import { resolveEngineSound } from "@aeronautic/engine-sound";
 * import {
 *   createEngineRun,
 *   createJetNoise,
 *   jetNoise,
 *   runEngine,
 * } from "@aeronautic/engine-sound/physics";
 *
 * const { values } = new Flight();
 * const run = runEngine(resolveEngineSound(), 1.1, values, createEngineRun());
 * const abeam = jetNoise(run, values, 0, createJetNoise());
 *
 * console.log(abeam.mixingDecibels, abeam.mixingHertz);
 * ```
 */
export const jetNoise = (
  run: EngineRun,
  air: EngineAir,
  cosine: number,
  target: JetNoise,
): JetNoise => {
  if (!run.isRunning || run.jetMetersPerSecond <= 1) {
    target.mixingDecibels = -Infinity;
    target.shockDecibels = -Infinity;

    return target;
  }

  writeMixing(run, air, cosine, target);
  writeShock(run, air, cosine, target);

  return target;
};

/**
 * Somewhere to write a jet's noise.
 * @returns A new one, silent
 * @example
 * ```tsx
 * import { createJetNoise } from "@aeronautic/engine-sound/physics";
 *
 * console.log(createJetNoise().mixingDecibels); // -Infinity
 * ```
 */
export const createJetNoise = (): JetNoise => ({
  mixingDecibels: -Infinity,
  mixingHertz: 100,
  largeShare: 0,
  crackleShare: 0,
  shockDecibels: -Infinity,
  shockHertz: 1000,
});
