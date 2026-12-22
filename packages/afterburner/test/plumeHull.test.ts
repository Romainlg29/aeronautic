import { describe, expect, it } from "vitest";
import { buildPlumeHull } from "../src/plumeHull";
import { jetHalfWidth, plumeExtent } from "../src/plumeProfile";
import { jetState } from "../src/jetState";
import {
  AFTERBURNER_PRESETS,
  resolveAfterburnerParams,
  resolveAfterburnerProfile,
  type AfterburnerPresetName,
} from "../src/presets";

/**
 * Read one vertex out of a hull.
 * @param positions The hull's position buffer
 * @param vertex Which vertex to read
 * @returns It, as [x, y, z]
 */
const vertexAt = (
  positions: ArrayLike<number>,
  vertex: number,
): [number, number, number] => [
  positions[vertex * 3],
  positions[vertex * 3 + 1],
  positions[vertex * 3 + 2],
];

describe("buildPlumeHull", () => {
  const sides = 10;

  const hull = buildPlumeHull(sides);

  const positions = hull.getAttribute("position").array;

  it("runs from the nozzle at the origin to the tip at x = 1", () => {
    expect(vertexAt(positions, 0)).toEqual([0, 0, 0]);
    expect(vertexAt(positions, 1)).toEqual([1, 0, 0]);
  });

  it("has two rings and a centre at each end", () => {
    expect(positions.length / 3).toBe(2 + sides * 2);
  });

  it("circumscribes the unit circle at both ends", () => {
    for (let side = 0; side < sides * 2; side++) {
      const [, y, z] = vertexAt(positions, 2 + side);

      expect(Math.hypot(y, z)).toBeGreaterThanOrEqual(1);
    }
  });

  it("is wound so every triangle exists", () => {
    expect(hull.getIndex()?.count).toBe(sides * 12);
  });
});

// The vertex stage opens the rings to the field's extent at each end, so the
// straight line between them has to hold the field everywhere between
describe("the per instance frustum", () => {
  for (const name of Object.keys(
    AFTERBURNER_PRESETS,
  ) as AfterburnerPresetName[]) {
    it(`holds every station of ${name}`, () => {
      const params = resolveAfterburnerParams(undefined, name);
      const profile = resolveAfterburnerProfile(undefined, name);

      for (const throttle of [0, 0.5, 1]) {
        const state = jetState(params, throttle, profile);
        const extent = plumeExtent(params);

        for (let step = 0; step <= 40; step++) {
          const x = (state.reachMeters * step) / 40;
          const along = x / state.reachMeters;

          const hullMeters =
            state.outerNearMeters +
            (state.outerFarMeters - state.outerNearMeters) * along;

          expect(hullMeters).toBeGreaterThanOrEqual(
            (jetHalfWidth(x, state) * extent) / 1.05 - 1e-9,
          );
        }
      }
    });
  }
});
