import { describe, expect, it } from "vitest";
import {
  breakdownAngles,
  breakdownFraction,
  liftSlope,
  planform,
  polhamus,
} from "../src";
import { fighterWing as airframe } from "./shapes";

const RADIANS_PER_DEGREE = Math.PI / 180;

describe("planform", () => {
  it("is the docs' fighter: a low aspect ratio delta", () => {
    const shape = planform(airframe);

    expect(shape.areaSquareMeters).toBeCloseTo(75.6, 1);
    expect(shape.aspectRatio).toBeGreaterThan(2);
    expect(shape.aspectRatio).toBeLessThan(3);
  });
});

describe("liftSlope", () => {
  it("is slender-wing theory's πA/2 for a slender wing", () => {
    const slender = {
      ...airframe,
      spanMeters: 2,
      rootChordMeters: 20,
      tipChordMeters: 0,
    };
    const aspectRatio = planform(slender).aspectRatio;

    expect(liftSlope(slender, 0)).toBeCloseTo((Math.PI * aspectRatio) / 2, 1);
  });

  it("nears 2π for a long straight wing", () => {
    const glider = {
      ...airframe,
      spanMeters: 40,
      rootChordMeters: 1,
      tipChordMeters: 1,
      leadingEdgeSweepRadians: 0,
    };

    expect(liftSlope(glider, 0)).toBeGreaterThan(5.2);
    expect(liftSlope(glider, 0)).toBeLessThan(2 * Math.PI);
  });

  it("rises with Mach number", () => {
    expect(liftSlope(airframe, 0.8)).toBeGreaterThan(liftSlope(airframe, 0));
  });
});

describe("polhamus", () => {
  it("gives a sharp swept edge about π of vortex lift, and a round one less", () => {
    const sharp = { ...airframe, leadingEdgeSharpness: 1 };
    const { vortex } = polhamus(sharp, 0);

    expect(vortex).toBeGreaterThan(2.5);
    expect(vortex).toBeLessThan(4);
    expect(
      polhamus({ ...airframe, leadingEdgeSharpness: 0.5 }, 0).vortex,
    ).toBeCloseTo(vortex / 2);
  });
});

describe("breakdown", () => {
  it("bursts later on a more swept edge", () => {
    expect(
      breakdownAngles(70 * RADIANS_PER_DEGREE).trailingEdge,
    ).toBeGreaterThan(breakdownAngles(55 * RADIANS_PER_DEGREE).trailingEdge);
    expect(
      breakdownAngles(70 * RADIANS_PER_DEGREE).trailingEdge /
        RADIANS_PER_DEGREE,
    ).toBeCloseTo(30, -1);
  });

  it("marches up the wing with the angle of attack", () => {
    let last = 1;

    for (let degrees = 0; degrees <= 40; degrees += 2) {
      const whole = breakdownFraction(airframe, degrees * RADIANS_PER_DEGREE);

      expect(whole).toBeLessThanOrEqual(last);
      last = whole;
    }

    expect(breakdownFraction(airframe, 2 * RADIANS_PER_DEGREE)).toBe(1);
    expect(breakdownFraction(airframe, 40 * RADIANS_PER_DEGREE)).toBe(0);
  });
});
