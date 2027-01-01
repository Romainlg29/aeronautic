import { rushSpectrum } from "../blades/bladeRush";
import {
  fineEddySpectrum,
  hissSpectrum,
  largeEddySpectrum,
  shockSpectrum,
} from "../noise/spectra";
import { createCrackle, createNoise, createRandom } from "../noise/synthesis";

// What the voices play, made once for each audio context
// See docs/design/engine-sound.md

/** Where the jet's loops peak at their own speed. */
const JET_LOOP_HERTZ = 600;

/** A loop of noise every source plays, each from its own place in it. */
export type LoopName = "fine" | "large" | "crackle" | "shock" | "hiss" | "rush";

/** What each is made of, and where it peaks at its own speed. */
const LOOPS = {
  large: { spectrum: largeEddySpectrum, seed: 1, peakHertz: JET_LOOP_HERTZ },
  fine: { spectrum: fineEddySpectrum, seed: 2, peakHertz: JET_LOOP_HERTZ },
  shock: { spectrum: shockSpectrum, seed: 3, peakHertz: JET_LOOP_HERTZ },
  hiss: { spectrum: hissSpectrum, seed: 4, peakHertz: 5000 },
  rush: { spectrum: rushSpectrum, seed: 5, peakHertz: 300 },
};

/**
 * Where a loop peaks at its own speed.
 * @internal
 */
export const loopHertz = (name: LoopName): number =>
  LOOPS[name === "crackle" ? "large" : name].peakHertz;

const createLoop = (name: LoopName, sampleRate: number): Float32Array => {
  if (name === "crackle") return createCrackle(createLoop("large", sampleRate));

  return createNoise({ ...LOOPS[name], sampleRate });
};

const made = new WeakMap<BaseAudioContext, Map<LoopName, AudioBuffer>>();

/**
 * A loop for one context, made the first time it is asked for: that takes a
 * few frames' worth of work, so ask for one a frame.
 * @param context The audio context
 * @param name Which loop
 * @returns It, to play
 * @internal
 */
export const getLoop = (
  context: BaseAudioContext,
  name: LoopName,
): AudioBuffer => {
  const loops = made.get(context) ?? new Map<LoopName, AudioBuffer>();
  const known = loops.get(name);

  if (known) return known;

  const samples = createLoop(name, context.sampleRate);
  const buffer = context.createBuffer(1, samples.length, context.sampleRate);

  buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
  loops.set(name, buffer);
  made.set(context, loops);

  return buffer;
};

/** A tone's harmonics, scaled so its root mean square is one. */
const createWave = (
  context: BaseAudioContext,
  amplitudes: readonly number[],
): PeriodicWave => {
  const random = createRandom(amplitudes.length);
  const power = amplitudes.reduce((sum, value) => sum + (value * value) / 2, 0);
  const real = new Float32Array(amplitudes.length);
  const imaginary = new Float32Array(amplitudes.length);

  for (const [index, amplitude] of amplitudes.entries()) {
    const phase = 2 * Math.PI * random();
    const scaled = amplitude / Math.sqrt(power);

    real[index] = scaled * Math.cos(phase);
    imaginary[index] = scaled * Math.sin(phase);
  }

  return context.createPeriodicWave(real, imaginary, {
    disableNormalization: true,
  });
};

/** The whine's harmonics fall 3 dB each, the first standing 3 dB over them. */
const WHINE = [0, 1, 0.36, 0.25, 0.18, 0.13];

/**
 * The fan's whine: the blades' passing and its harmonics.
 * @param context The audio context
 * @returns The wave, its first harmonic the blades' passing
 * @internal
 */
export const createWhine = (context: BaseAudioContext): PeriodicWave =>
  createWave(context, WHINE);

/** A hole's modes, as harmonics of a quarter of an eddy's crossing of it. */
const HOWL = [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0.7, 0, 0, 0, 0.5];

/**
 * The tones of a hole in the skin, which are no harmonics of one another.
 * @param context The audio context
 * @returns The wave, its first harmonic a third of the lowest tone
 * @internal
 */
export const createHowl = (context: BaseAudioContext): PeriodicWave =>
  createWave(context, HOWL);

/**
 * The buzz-saw: a harmonic of every turn of the fan, each blade's shock a
 * little unlike the next, strongest at an eighth to a half of the blades'
 * passing.
 * @param context The audio context
 * @param blades How many blades there are
 * @param place Which engine it is: no two fans' blades are set alike
 * @returns The wave, its first harmonic the fan's own turning
 * @internal
 */
export const createBuzz = (
  context: BaseAudioContext,
  blades: number,
  place: number,
): PeriodicWave => {
  const random = createRandom(blades + 1000 * place);
  const amplitudes = [0];

  for (let harmonic = 1; harmonic < Math.max(blades, 2); harmonic++) {
    const passing = harmonic / blades;
    const slope = passing < 0.125 ? 50 : passing > 0.5 ? -30 : 0;
    const from = passing < 0.125 ? 0.125 : 0.5;
    const level = slope * Math.log10(passing / from);

    amplitudes.push((0.4 + random()) * 10 ** (level / 20));
  }

  return createWave(context, amplitudes);
};
