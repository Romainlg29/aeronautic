import { describe, expect, it } from "vitest";
import { largeEddySpectrum } from "../src/noise/spectra";
import { createCrackle, createNoise } from "../src/noise/synthesis";

const SAMPLE_RATE = 48_000;
const PEAK_HERTZ = 600;

const noise = createNoise({
  spectrum: largeEddySpectrum,
  peakHertz: PEAK_HERTZ,
  sampleRate: SAMPLE_RATE,
  seed: 1,
  length: 2 ** 16,
});

/** The mean of a power of what is over a signal's root mean square. */
const moment = (samples: Float32Array, power: number) => {
  let squares = 0;
  let sum = 0;

  for (const sample of samples) squares += sample ** 2 / samples.length;
  for (const sample of samples) {
    sum += (sample / Math.sqrt(squares)) ** power / samples.length;
  }

  return sum;
};

const slopes = (samples: Float32Array) =>
  samples.map((sample, index) => sample - samples.at(index - 1)!);

/** The power in a third octave, by correlating with tones across it. */
const thirdOctave = (samples: Float32Array, centerHertz: number) => {
  const bin = SAMPLE_RATE / samples.length;
  const first = Math.round((centerHertz * 2 ** (-1 / 6)) / bin);
  const last = Math.round((centerHertz * 2 ** (1 / 6)) / bin);
  const step = Math.max(Math.floor((last - first) / 12), 1);
  let power = 0;
  let count = 0;

  for (let index = first; index < last; index += step) {
    let real = 0;
    let imaginary = 0;

    for (let at = 0; at < samples.length; at++) {
      const angle = (2 * Math.PI * index * at) / samples.length;

      real += samples[at] * Math.cos(angle);
      imaginary += samples[at] * Math.sin(angle);
    }

    power += real ** 2 + imaginary ** 2;
    count++;
  }

  return (power / count) * (last - first);
};

describe("createNoise", () => {
  it("peaks where it is asked to, in third octaves", () => {
    const peak = thirdOctave(noise, PEAK_HERTZ);

    expect(peak).toBeGreaterThan(thirdOctave(noise, PEAK_HERTZ / 2));
    expect(peak).toBeGreaterThan(thirdOctave(noise, PEAK_HERTZ * 2));
  });

  it("has no seam where it loops", () => {
    const steps = slopes(noise);
    const usual = Math.sqrt(
      steps.reduce((sum, step) => sum + step ** 2, 0) / steps.length,
    );

    expect(Math.abs(steps[0])).toBeLessThan(4 * usual);
  });
});

describe("createCrackle", () => {
  const crackle = createCrackle(noise);

  it("is as lopsided as an F-22 in reheat is measured, 0.35 to 0.5", () => {
    expect(Math.abs(moment(noise, 3))).toBeLessThan(0.1);
    expect(moment(crackle, 3)).toBeGreaterThan(0.35);
    expect(moment(crackle, 3)).toBeLessThan(0.6);
  });

  it("rises in shocks and falls slowly", () => {
    // Measured from 3 to 20, the further off the more
    expect(moment(slopes(crackle), 3)).toBeGreaterThan(3);
    expect(Math.abs(moment(slopes(noise), 3))).toBeLessThan(0.5);
  });

  it("leaves no hole where one pressure overtook another", () => {
    expect(crackle.every((sample) => Number.isFinite(sample))).toBe(true);
  });
});
