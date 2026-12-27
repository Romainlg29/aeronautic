import { bandPeak, type Spectrum } from "./spectra";
import { inverseTransform } from "./transform";

// Noise of a given spectrum, as loops to play at the pitch the engine asks
// See docs/design/engine-sound.md

/** The loops' length: 5.5 s at 48 kHz, as long again an octave lower. */
const LOOP_SAMPLES = 2 ** 18;

/** Under this the loops are silent: no speaker plays it. */
const LOWEST_HERTZ = 10;

/**
 * Random numbers from 0 to 1, the same every time (mulberry32).
 * @param seed Which sequence
 * @returns The next number, each call
 * @internal
 */
export const createRandom = (seed: number): (() => number) => {
  let state = seed;

  return () => {
    state = (state + 0x6d2b79f5) | 0;

    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);

    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;

    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
};

/**
 * Take a signal's mean out, and bring its root mean square to one.
 * @param samples The signal, changed in place
 * @returns It
 * @internal
 */
const normalize = (samples: Float32Array): Float32Array => {
  let sum = 0;
  let squares = 0;

  for (const sample of samples) sum += sample;

  const mean = sum / samples.length;

  for (const sample of samples) squares += (sample - mean) ** 2;

  const scale = 1 / Math.sqrt(squares / samples.length || 1);

  for (let index = 0; index < samples.length; index++) {
    samples[index] = (samples[index] - mean) * scale;
  }

  return samples;
};

/** How a loop of noise is made. */
export type NoiseOptions = {
  spectrum: Spectrum;

  /** Where it peaks, in third octaves, played at its own speed */
  peakHertz: number;
  sampleRate: number;
  seed: number;

  /** How many samples, a power of two */
  length?: number;
};

/**
 * A loop of noise with a spectrum, its root mean square one. Every tone in it
 * fits the loop a whole number of times, so it has no seam.
 * @param options Its spectrum, its peak and its length
 * @returns The samples
 * @example
 * ```tsx
 * import { createNoise, fineEddySpectrum } from "@aeronautic/engine-sound/physics";
 *
 * const roar = createNoise({
 *   spectrum: fineEddySpectrum,
 *   peakHertz: 400,
 *   sampleRate: 48_000,
 *   seed: 1,
 * });
 *
 * console.log(roar.length);
 * ```
 */
export const createNoise = ({
  spectrum,
  peakHertz,
  sampleRate,
  seed,
  length = LOOP_SAMPLES,
}: NoiseOptions): Float32Array => {
  const real = new Float64Array(length);
  const imaginary = new Float64Array(length);
  const random = createRandom(seed);
  const peak = peakHertz / bandPeak(spectrum);
  const first = Math.ceil((LOWEST_HERTZ * length) / sampleRate);

  // Only the positive frequencies: the real part of the result is the noise
  for (let index = first; index < length / 2; index++) {
    const amplitude = Math.sqrt(
      spectrum((index * sampleRate) / (length * peak)),
    );
    const phase = 2 * Math.PI * random();

    real[index] = amplitude * Math.cos(phase);
    imaginary[index] = amplitude * Math.sin(phase);
  }

  inverseTransform(real, imaginary);

  return normalize(Float32Array.from(real));
};

/** How lopsided the crackle's pressure is: a skewness of 0.46. */
const CRACKLE_SKEW = 0.15;

/** How far past its first shock the wave has steepened. */
const CRACKLE_STEEPENING = 1.6;

/**
 * Turn noise into crackle, as a loud jet's is: its pressure swings further up
 * than down, and its strong pressures outrun the weak ones until they arrive
 * as shocks.
 * @param noise The noise, its root mean square one
 * @returns A new loop, as long
 * @internal
 */
export const createCrackle = (noise: Float32Array): Float32Array => {
  const { length } = noise;
  const skewed = normalize(
    noise.map((sample) => Math.exp(CRACKLE_SKEW * sample)),
  );
  let slopes = 0;

  for (let index = 1; index < length; index++) {
    slopes += (skewed[index] - skewed[index - 1]) ** 2;
  }

  const early = CRACKLE_STEEPENING / Math.sqrt(slopes / length);
  const crackle = new Float32Array(length).fill(-Infinity);

  // Each pair of samples lands early by its own pressure. Where a strong one
  // has overtaken a weak one, the strong one is what arrives
  for (let index = 0; index < length; index++) {
    const here = skewed[index];
    const next = skewed[(index + 1) % length];
    const from = index - early * here;
    const to = index + 1 - early * next;
    const low = Math.min(from, to);
    const high = Math.max(from, to);

    for (let place = Math.ceil(low); place <= high; place++) {
      const share = to === from ? 0 : (place - from) / (to - from);
      const wrapped = (place + length) % length;

      crackle[wrapped] = Math.max(
        crackle[wrapped],
        here + (next - here) * share,
      );
    }
  }

  return normalize(crackle);
};
