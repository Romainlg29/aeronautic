import { describe, expect, it } from "vitest";
import {
  angleOfAttackForLoad,
  criticalPressure,
  flightState,
  karmanTsien,
} from "../src/aerodynamics";
import { moistAir } from "@aeronautic/core";
import { defaultVaporAirframe } from "../src/types";

const airframe = defaultVaporAirframe();
const air = moistAir(0, 0.8);
const RADIANS_PER_DEGREE = Math.PI / 180;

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
