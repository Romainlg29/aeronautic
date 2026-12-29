import { describe, expect, it } from "vitest";
import {
  angleOfAttackForLoad,
  breakdownAngles,
  breakdownFraction,
  criticalPressure,
  flightState,
  karmanTsien,
  liftSlope,
  planform,
  polhamus,
} from "../src/aerodynamics";
import { moistAir } from "@aeronautic/core";
import { defaultVaporAirframe } from "../src/types";

const airframe = defaultVaporAirframe();
const air = moistAir(0, 0.8);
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

describe("flightState", () => {
  it("is one g in a level cruise, near enough", () => {
    const alpha = angleOfAttackForLoad(airframe, 1, 200, air);
    const state = flightState(
      airframe,
      { airspeedMetersPerSecond: 200, angleOfAttackRadians: alpha },
      air,
    );

    expect(state.loadFactor).toBeCloseTo(1, 3);
    expect(alpha / RADIANS_PER_DEGREE).toBeGreaterThan(1);
    expect(alpha / RADIANS_PER_DEGREE).toBeLessThan(6);
  });

  it("needs more angle of attack to pull harder, and the circulation follows", () => {
    const easy = angleOfAttackForLoad(airframe, 3, 180, air);
    const hard = angleOfAttackForLoad(airframe, 7, 180, air);

    expect(hard).toBeGreaterThan(easy);

    const circulation = (alpha: number) =>
      flightState(
        airframe,
        { airspeedMetersPerSecond: 180, angleOfAttackRadians: alpha },
        air,
      ).tipCirculation;

    expect(circulation(hard) / circulation(easy)).toBeCloseTo(7 / 3, 3);
  });

  it("stops at the stall", () => {
    const alpha = angleOfAttackForLoad(airframe, 50, 100, air);

    expect(alpha / RADIANS_PER_DEGREE).toBeGreaterThan(20);
    expect(alpha / RADIANS_PER_DEGREE).toBeLessThan(50);
  });

  it("grows its leading-edge vortex with the angle of attack", () => {
    const at = (degrees: number) =>
      flightState(
        airframe,
        {
          airspeedMetersPerSecond: 150,
          angleOfAttackRadians: degrees * RADIANS_PER_DEGREE,
        },
        air,
      ).leadingEdgeCirculation;

    expect(at(0)).toBe(0);
    expect(at(10)).toBeGreaterThan(at(5));
  });
});

describe("compressibility", () => {
  it("is Prandtl–Glauert for a weak disturbance", () => {
    expect(karmanTsien(-1e-4, 0.6)).toBeCloseTo(-1e-4 / 0.8, 8);
  });

  it("is sonic at a pressure coefficient of zero at Mach one", () => {
    expect(criticalPressure(1)).toBeCloseTo(0, 6);
    expect(criticalPressure(0.8)).toBeCloseTo(-0.435, 2);
  });
});
