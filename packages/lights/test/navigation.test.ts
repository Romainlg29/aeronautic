import { describe, expect, it } from "vitest";
import {
  NAV_OVERLAP_CANDELAS,
  navigationArea,
  navigationIntensity,
  navigationVertical,
  type NavigationSide,
} from "../src/navigation";

// The minima of 25.1391 and 25.1393, band by band
const forwardMinimum = (azimuth: number) =>
  azimuth <= 10 ? 40 : azimuth <= 20 ? 30 : 5;

const VERTICAL_BANDS: readonly (readonly [number, number])[] = [
  [5, 0.9],
  [10, 0.8],
  [15, 0.7],
  [20, 0.5],
  [30, 0.3],
  [40, 0.1],
  [90, 0.05],
];

const verticalMinimum = (elevation: number) => {
  const elevationDegrees = Math.abs(elevation);

  if (elevationDegrees === 0) return 1;

  return VERTICAL_BANDS.find(([top]) => elevationDegrees <= top)?.[1] ?? 0.05;
};

/**
 * How far an azimuth is past a light's own angle.
 * @param side The light
 * @param azimuth Degrees from dead ahead
 * @returns Degrees
 */
const pastEdge = (side: NavigationSide, azimuth: number) => {
  const edges =
    side === "left" ? [0, 110] : side === "right" ? [-110, 0] : [-110, 110];

  return Math.min(
    ...edges.map((edge) => {
      const offset = Math.abs(azimuth - edge) % 360;

      return Math.min(offset, 360 - offset);
    }),
  );
};

describe("navigationIntensity", () => {
  it("meets every minimum inside each light's angle", () => {
    // Every point under its minimum, asserted once: an expect a point is
    // most of the sweep's time
    const under: string[] = [];

    for (let azimuth = 0; azimuth <= 110; azimuth += 0.5) {
      for (let elevation = -90; elevation <= 90; elevation += 0.5) {
        const minimum =
          forwardMinimum(azimuth) * verticalMinimum(elevation) - 1e-9;

        if (navigationIntensity("left", azimuth, elevation) < minimum) {
          under.push(`left ${azimuth}° ${elevation}°`);
        }

        if (navigationIntensity("right", -azimuth, elevation) < minimum) {
          under.push(`right ${-azimuth}° ${elevation}°`);
        }
      }
    }

    for (let azimuth = 110; azimuth <= 250; azimuth += 0.5) {
      if (navigationIntensity("aft", azimuth, 0) < 20) {
        under.push(`aft ${azimuth}°`);
      }
    }

    expect(under).toEqual([]);
  });

  it("gives the minimum itself where the bands meet", () => {
    expect(navigationIntensity("left", 0, 0)).toBe(40);
    expect(navigationIntensity("left", 20, 0)).toBe(30);
    expect(navigationIntensity("right", -110, 0)).toBe(5);
    expect(navigationIntensity("aft", 180, 0)).toBe(20);
    expect(navigationIntensity("left", 0, 40)).toBeCloseTo(4);
  });

  it("stays within the overlap maxima past each edge", () => {
    const sides: NavigationSide[] = ["left", "right", "aft"];

    for (const side of sides) {
      for (let azimuth = -180; azimuth < 180; azimuth += 0.25) {
        const limits = NAV_OVERLAP_CANDELAS[side][navigationArea(azimuth)];

        if (!limits) continue;

        const past = pastEdge(side, azimuth);
        const intensity = navigationIntensity(side, azimuth, 0);

        const limit =
          past >= 20 ? limits[1] : past >= 10 ? limits[0] : Infinity;

        expect(intensity).toBeLessThanOrEqual(limit + 1e-9);
      }
    }
  });

  it("fades without a step at an edge", () => {
    const at = navigationIntensity("left", 0, 0);
    const justPast = navigationIntensity("left", -0.01, 0);

    expect(justPast).toBeLessThan(at);
    expect(justPast).toBeGreaterThan(at * 0.99);
  });

  it("scales inside, and can be told to spill nothing", () => {
    expect(
      navigationIntensity("left", -30, 0, { intensityScale: 1, spill: 0 }),
    ).toBe(0);
    expect(
      navigationIntensity("left", 30, 0, { intensityScale: 2, spill: 0 }),
    ).toBeCloseTo(2 * navigationIntensity("left", 30, 0));
  });
});

describe("navigationVertical", () => {
  it("is one in the horizontal plane and a twentieth overhead", () => {
    expect(navigationVertical(0)).toBe(1);
    expect(navigationVertical(90)).toBe(0.05);
    expect(navigationVertical(-90)).toBe(0.05);
  });
});

describe("navigationArea", () => {
  it("splits the horizon at dead ahead and 110° either side", () => {
    expect(navigationArea(5)).toBe("left");
    expect(navigationArea(-5)).toBe("right");
    expect(navigationArea(111)).toBe("aft");
    expect(navigationArea(-179)).toBe("aft");
    expect(navigationArea(500)).toBe("aft");
  });
});
