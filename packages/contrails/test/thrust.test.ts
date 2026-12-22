import {
  moistAir,
  SEA_LEVEL_KELVIN,
  SEA_LEVEL_PASCALS,
} from "@aeronautic/core";
import { describe, expect, it } from "vitest";
import { reheatConsumption, thrustLapse } from "../src/thrust";

describe("the thrust lapse", () => {
  it("is the whole thrust standing at sea level", () => {
    expect(thrustLapse(SEA_LEVEL_PASCALS, SEA_LEVEL_KELVIN, 0)).toBeCloseTo(
      1,
      6,
    );
  });

  it("leaves about a third at the tropopause at Mach 0.85", () => {
    const air = moistAir(11_000, 0, 0);

    expect(
      thrustLapse(air.pressurePascals, air.temperatureKelvin, 0.85),
    ).toBeCloseTo(0.358, 2);
  });

  it("falls faster once the inlet is hotter than the throttle ratio", () => {
    const at = (mach: number) =>
      thrustLapse(SEA_LEVEL_PASCALS, SEA_LEVEL_KELVIN, mach) /
      (1 + 0.2 * mach ** 2) ** 3.5;

    expect(at(0.8)).toBeLessThan(at(0));
  });

  it("falls faster dry than with reheat once the inlet is hot", () => {
    expect(
      thrustLapse(SEA_LEVEL_PASCALS, SEA_LEVEL_KELVIN, 1, "military"),
    ).toBeLessThan(thrustLapse(SEA_LEVEL_PASCALS, SEA_LEVEL_KELVIN, 1));

    // And the same while it is not
    const air = moistAir(11_000, 0, 0);

    expect(
      thrustLapse(air.pressurePascals, air.temperatureKelvin, 0.85, "military"),
    ).toBe(thrustLapse(air.pressurePascals, air.temperatureKelvin, 0.85));
  });
});

describe("reheat's consumption", () => {
  it("costs Mattingly's 1.8 times the dry standing, 1.6 at Mach 0.85", () => {
    expect(reheatConsumption(0)).toBeCloseTo(1.778, 3);
    expect(reheatConsumption(0.85)).toBeCloseTo(1.584, 3);
  });
});
