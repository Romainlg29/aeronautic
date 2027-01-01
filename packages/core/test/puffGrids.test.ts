import { describe, expect, it } from "vitest";
import {
  PUFF_SIZE,
  fitPuffLevels,
  puffCount,
  puffLevels,
  puffSize,
  puffsPerWidth,
  writePuffs,
} from "../src/puffs/puffGrids";

// A plume spreading as the square root of its age, from a metre at 0.1 s
const sigma = (age: number) => Math.sqrt(age / 0.1);

const trail = {
  startSeconds: 0.1,
  oldestSeconds: 60,
  speedMetersPerSecond: 250,
};

describe("puffs", () => {
  it("are about four to a width for an even split", () => {
    expect(puffsPerWidth(PUFF_SIZE)).toBeCloseTo(3.77, 2);
  });

  it("are sized back from how many there are", () => {
    for (const size of [0.3, 0.5, PUFF_SIZE, 0.9]) {
      expect(puffSize(puffsPerWidth(size))).toBeCloseTo(size, 6);
    }
  });

  it("are left closer where the plume is thin", () => {
    const levels = puffLevels(sigma, trail, 3.77);

    for (let index = 1; index < levels.length; index++) {
      expect(levels[index].exponent).toBeGreaterThan(
        levels[index - 1].exponent,
      );
      expect(levels[index].from).toBe(levels[index - 1].to);
    }

    // Never further apart than the width asks
    for (const level of levels) {
      const spacing = 250 * 2 ** level.exponent;

      expect(spacing).toBeLessThanOrEqual(sigma(level.from) / 3.77 + 1e-9);
    }
  });

  it("fit the room there is", () => {
    const levels = fitPuffLevels(sigma, trail, 2000);

    expect(puffCount(levels)).toBeLessThanOrEqual(2000);
    expect(puffCount(levels)).toBeGreaterThan(1000);
  });

  it("stay where they were left, and keep their ice", () => {
    const levels = puffLevels(sigma, trail, 3.77);
    const before = new Float32Array(4 * 40000);
    const after = new Float32Array(4 * 40000);

    const drawn = writePuffs(levels, 100, before);

    writePuffs(levels, 100.25, after);

    // A puff's name is at an age a quarter of a second older a frame on
    const ages = new Map<number, number>();

    for (let index = 0; index < drawn; index++) {
      ages.set(before[index * 4 + 1], before[index * 4]);
    }

    let matched = 0;

    for (let index = 0; index < drawn; index++) {
      const was = ages.get(after[index * 4 + 1]);

      if (was !== undefined && Math.abs(after[index * 4] - was - 0.25) < 1e-4) {
        matched++;
      }
    }

    expect(matched).toBeGreaterThan(drawn * 0.9);

    // The seconds of trail their ice stands for sum to the trail's
    let seconds = 0;

    for (let index = 0; index < drawn; index++) {
      seconds += before[index * 4 + 2];
    }

    expect(seconds).toBeCloseTo(60 - 0.1, 0);
  });
});
