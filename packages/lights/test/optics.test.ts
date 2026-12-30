import { henyeyGreenstein } from "@aeronautic/core";
import { extinction } from "@aeronautic/core";
import { describe, expect, it } from "vitest";
import {
  beamHalfAngles,
  beamIntensity,
  beamRange,
  LAMP,
  rayleighPhase,
} from "../src/beam";

/**
 * A phase function over the sphere.
 * @param phase It
 * @returns Its integral, which should be one
 */
const sphere = (phase: (cos: number) => number) => {
  let sum = 0;
  const steps = 20_000;

  for (let step = 0; step < steps; step++) {
    const cos = -1 + (2 * (step + 0.5)) / steps;

    sum += phase(cos) * 2 * Math.PI * (2 / steps);
  }

  return sum;
};

describe("the beams", () => {
  it("fall to a tenth at the edge of their spread", () => {
    const lamp = LAMP.landing;
    const across = Math.tan((5.5 * Math.PI) / 180);
    const up = Math.tan((6 * Math.PI) / 180);

    expect(beamIntensity(lamp, 0, 0, 1)).toBe(600_000);
    expect(beamIntensity(lamp, across, 0, 1)).toBeCloseTo(60_000, 6);
    expect(beamIntensity(lamp, 0, up, 1)).toBeCloseTo(60_000, 6);
    expect(beamIntensity(lamp, 0, 0, -1)).toBe(0);
  });

  it("reach a share of their peak at their half-angles", () => {
    const lamp = LAMP.taxi;
    const [across] = beamHalfAngles(lamp, 1e-3);

    expect(beamIntensity(lamp, Math.tan(across), 0, 1)).toBeCloseTo(75, 6);
  });

  it("scatter by phase functions that sum to one", () => {
    expect(sphere(rayleighPhase)).toBeCloseTo(1, 4);
    expect(sphere((cos) => henyeyGreenstein(cos, 0.7))).toBeCloseTo(1, 3);
  });

  it("show further in thicker haze", () => {
    const clear = beamRange(LAMP.landing, extinction(23_000), 1e-2);
    const hazy = beamRange(LAMP.landing, extinction(2_000), 1e-2);

    expect(hazy).toBeGreaterThan(clear * 5);
  });
});
