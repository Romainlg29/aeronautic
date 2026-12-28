// What turning blades sound like in one direction
// See docs/design/engine-sound.md, "Blades"

/** The most harmonics of the blades' passing that are worked out. @internal */
export const BLADE_HARMONICS = 24;

/** Blades, and what they push the air with now. */
export type TurningBlades = {
  /** From the hub to a blade's tip, metres */
  radiusMeters: number;

  /** How many blades */
  blades: number;

  /** How wide a blade is, metres */
  chordMeters: number;

  /** How fast they turn */
  rotorSpeedRadiansPerSecond: number;

  /** What they push with along their axis, newtons */
  thrustNewtons: number;

  /** What turning them takes, watts */
  shaftPowerWatts: number;
};

/** The air they turn in, and how they go through it. */
export type BladeNoiseAir = {
  densityKilogramsPerCubicMeter: number;
  soundMetersPerSecond: number;
  airspeedMetersPerSecond: number;
};

/** Where they are heard from, as seen from where the sound left. */
export type BladeNoiseDirection = {
  /** The cosine of its angle off the axis, the way the thrust goes */
  axisCosine: number;

  /** The cosine of its angle off the way they fly */
  flightCosine: number;
};

/**
 * What blades sound like in one direction, one metre from them. The levels are
 * in decibels of sound pressure.
 */
export type BladeNoise = {
  /** The blades' passing at the source. Its harmonics are multiples of it */
  passingHertz: number;

  /** Each harmonic's level, the passing's first. -Infinity with none */
  harmonicDecibels: Float64Array;

  /** The rush of the air off the blades, and its peak in third octaves */
  rushDecibels: number;
  rushHertz: number;
};

/**
 * Somewhere to write what blades sound like, once, for every frame.
 * @returns Silence
 * @example
 * ```tsx
 * import { createBladeNoise } from "@aeronautic/engine-sound/physics";
 *
 * console.log(createBladeNoise().harmonicDecibels.length); // 24
 * ```
 */
export const createBladeNoise = (): BladeNoise => ({
  passingHertz: 0,
  harmonicDecibels: new Float64Array(BLADE_HARMONICS).fill(-Infinity),
  rushDecibels: -Infinity,
  rushHertz: 100,
});
