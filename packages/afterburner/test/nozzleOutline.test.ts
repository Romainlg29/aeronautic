import { describe, expect, it } from "vitest";
import {
  clampNozzleSquareness,
  nozzleOutlineFit,
  NOZZLE_SQUARENESS_MAX,
  NOZZLE_SQUARENESS_MIN,
} from "../src/nozzleOutline";
import { jetState } from "../src/jetState";
import {
  resolveAfterburnerParams,
  resolveAfterburnerProfile,
} from "../src/presets";

/**
 * The shader's measure of a point against an outline, at the lip, on the CPU.
 * @param y Up the nozzle frame
 * @param z Across it
 * @param aspect Width over height
 * @param squareness The exponent
 * @returns The point's radius, in round radii of the outline's area
 */
const measure = (y: number, z: number, aspect: number, squareness: number) => {
  const { areaScale } = nozzleOutlineFit(aspect, squareness);
  const exponent = clampNozzleSquareness(squareness);
  const stretch = Math.sqrt(aspect);

  return (
    (Math.abs(z / stretch) ** exponent + Math.abs(y * stretch) ** exponent) **
      (1 / exponent) /
    areaScale
  );
};

const SHAPES: [number, number][] = [
  [1, 2],
  [1.4, 2],
  [3, 4],
  [2, 8],
  [1, 1],
  [0.5, 0.7],
  [4, 24],
];

describe("nozzleOutlineFit", () => {
  it("is a unit circle for a round nozzle", () => {
    const fit = nozzleOutlineFit(1, 2);

    expect(fit.areaScale).toBeCloseTo(1, 10);
    expect(fit.reach).toBeCloseTo(1, 10);
  });

  it("keeps the area of the round exit", () => {
    for (const [aspect, squareness] of SHAPES) {
      // Count the grid cells inside, over a square holding the whole outline
      const { reach } = nozzleOutlineFit(aspect, squareness);
      const cells = 600;
      const size = (2 * reach) / cells;
      let inside = 0;

      for (let i = 0; i < cells; i += 1) {
        for (let j = 0; j < cells; j += 1) {
          const y = -reach + (i + 0.5) * size;
          const z = -reach + (j + 0.5) * size;

          if (measure(y, z, aspect, squareness) < 1) inside += 1;
        }
      }

      expect(inside * size * size).toBeCloseTo(Math.PI, 1);
    }
  });

  it("reaches as far as the outline does, and not much further", () => {
    for (const [aspect, squareness] of SHAPES) {
      const { reach } = nozzleOutlineFit(aspect, squareness);
      let furthest = 0;

      // Walk the outline: every direction, out to where the measure is one
      for (let step = 0; step < 3600; step += 1) {
        const angle = (step / 3600) * 2 * Math.PI;
        const y = Math.sin(angle);
        const z = Math.cos(angle);

        // The measure is one-homogeneous, so the outline is at 1 / measure
        furthest = Math.max(furthest, 1 / measure(y, z, aspect, squareness));
      }

      expect(furthest).toBeLessThanOrEqual(reach + 1e-9);
      expect(furthest).toBeGreaterThan(reach * 0.7);
    }
  });

  it("holds the squareness to what can be drawn", () => {
    expect(clampNozzleSquareness(0)).toBe(NOZZLE_SQUARENESS_MIN);
    expect(clampNozzleSquareness(1000)).toBe(NOZZLE_SQUARENESS_MAX);
    expect(clampNozzleSquareness(3)).toBe(3);
  });

  it("widens the plume's bounds by its reach", () => {
    const profile = resolveAfterburnerProfile();
    const round = jetState(resolveAfterburnerParams(), 1, profile);
    const oval = jetState(
      resolveAfterburnerParams({ nozzleAspect: 2 }),
      1,
      profile,
    );
    const { reach } = nozzleOutlineFit(2, 2);

    expect(oval.outerNearMeters).toBeCloseTo(round.outerNearMeters * reach, 6);
    expect(oval.outerFarMeters).toBeCloseTo(round.outerFarMeters * reach, 6);
    expect(oval.reachMeters).toBeCloseTo(round.reachMeters, 6);
  });
});
