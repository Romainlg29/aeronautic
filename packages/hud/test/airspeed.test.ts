import { Flight, SEA_LEVEL_PASCALS } from "@aeronautic/core";
import { describe, expect, it } from "vitest";
import { calibratedAirspeed, impactPressureRatio } from "../src/physics";

const KNOTS = 3600 / 1852;

describe("calibratedAirspeed", () => {
  it.each([0.2, 0.9, 1.4, 2])(
    "is the true airspeed at sea level on a standard day, at Mach %s",
    (mach) => {
      const { soundMetersPerSecond } = new Flight().values;

      expect(calibratedAirspeed(mach, SEA_LEVEL_PASCALS)).toBeCloseTo(
        mach * soundMetersPerSecond,
        1,
      );
    },
  );

  // By hand: qc/p = 1.128^3.5 - 1 = 0.5243, qc/p0 = 0.1176, V/a0 = 0.4018
  it("is well under the true airspeed at altitude", () => {
    expect(calibratedAirspeed(0.8, 22_732) * KNOTS).toBeCloseTo(265.8, 0);
  });

  it("is zero standing", () => {
    expect(calibratedAirspeed(0, SEA_LEVEL_PASCALS)).toBe(0);
  });
});

describe("impactPressureRatio", () => {
  it("is the same from either side of Mach one", () => {
    expect(impactPressureRatio(1)).toBeCloseTo(
      impactPressureRatio(1 + 1e-9),
      5,
    );
  });
});
