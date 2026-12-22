import { describe, expect, it } from "vitest";
import {
  BLONDEL_REY_SECONDS,
  blondelReyWindow,
  effectiveRatio,
  flashFilmed,
  flashSeen,
  peakIntensity,
  perceivedDuration,
  pulseAt,
  pulseEnergy,
  type Pulse,
} from "../src/flash";

const xenon: Pulse = { shape: "exponential", durationSeconds: 2e-4 };
const led: Pulse = { shape: "rectangular", durationSeconds: 0.1 };

/**
 * Blondel–Rey by brute force: the best window over a fine grid.
 * @param pulse The flash
 * @returns Ie over the peak
 */
const bruteForce = (pulse: Pulse) => {
  let best = 0;
  const end = pulse.durationSeconds * 20;

  for (let step = 1; step <= 4000; step++) {
    const t2 = (end * step) / 4000;

    best = Math.max(
      best,
      pulseEnergy(pulse, 0, t2) / (BLONDEL_REY_SECONDS + t2),
    );
  }

  return best;
};

describe("Blondel–Rey", () => {
  it("gives a rectangular pulse I d / (0.2 + d)", () => {
    expect(effectiveRatio(led)).toBeCloseTo(0.1 / 0.3, 12);
  });

  it("finds the best window, where the intensity has fallen to Ie", () => {
    const t2 = blondelReyWindow(xenon);

    expect(pulseAt(xenon, t2)).toBeCloseTo(effectiveRatio(xenon), 9);
    expect(effectiveRatio(xenon)).toBeCloseTo(bruteForce(xenon), 6);
  });

  it("makes a 0.2 ms flash about a thousandth as bright as its peak", () => {
    expect(peakIntensity(xenon, 400)).toBeGreaterThan(400_000);
    expect(peakIntensity(xenon, 400)).toBeLessThan(410_000);
  });

  it("holds Ie for long enough to carry the flash's light", () => {
    for (const pulse of [xenon, led]) {
      expect(perceivedDuration(pulse) * effectiveRatio(pulse)).toBeCloseTo(
        pulseEnergy(pulse, 0, Infinity),
        12,
      );
    }

    expect(perceivedDuration(led)).toBeCloseTo(0.3, 12);
  });
});

describe("flashSeen and flashFilmed", () => {
  it("shows the eye Ie, then nothing, once a period", () => {
    expect(flashSeen(xenon, 1, 0.05)).toBe(1);
    expect(flashSeen(xenon, 1, 0.5)).toBe(0);
    expect(flashSeen(xenon, 1, 3.1)).toBe(1);
  });

  it("gives a camera the flash's light over its exposure", () => {
    // A frame that takes the whole flash, and the one after it
    const frame = 1 / 60;
    const ratio = effectiveRatio(xenon);

    expect(flashFilmed(xenon, 1, frame / 2, frame)).toBeCloseTo(
      pulseEnergy(xenon, 0, Infinity) / frame / ratio,
      6,
    );
    expect(flashFilmed(xenon, 1, frame * 1.5, frame)).toBeCloseTo(0, 6);
  });

  it("averages to the same light either way", () => {
    let eye = 0;
    let camera = 0;
    const frame = 1 / 60;

    for (let index = 1; index <= 600; index++) {
      eye += flashSeen(led, 1.25, index * frame) * frame;
      camera += flashFilmed(led, 1.25, index * frame, frame) * frame;
    }

    expect(Math.abs(camera / eye - 1)).toBeLessThan(0.05);
  });
});
