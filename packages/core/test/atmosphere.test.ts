import { describe, expect, it } from "vitest";
import {
  dewPoint,
  moistAir,
  ramPressure,
  saturationPressure,
  speedOfSound,
  standardAtmosphere,
} from "../src/atmosphere";

describe("standardAtmosphere", () => {
  it("is the standard day at sea level", () => {
    const air = standardAtmosphere(0);

    expect(air.temperatureKelvin).toBeCloseTo(288.15);
    expect(air.pressurePascals).toBeCloseTo(101_325);
  });

  it("is the tropopause's at 11 km", () => {
    const air = standardAtmosphere(11_000);

    expect(air.temperatureKelvin).toBeCloseTo(216.65, 1);
    expect(air.pressurePascals / 1000).toBeCloseTo(22.632, 1);
  });

  it("matches the standard's tables at its layer boundaries", () => {
    expect(standardAtmosphere(0).pressure).toBeCloseTo(1);
    expect(standardAtmosphere(11_000).pressure).toBeCloseTo(0.2234, 3);
    expect(standardAtmosphere(20_000).pressure).toBeCloseTo(0.05403, 4);
    expect(standardAtmosphere(32_000).temperatureKelvin).toBeCloseTo(228.65);
    expect(standardAtmosphere(32_000).pressure).toBeCloseTo(0.008567, 5);
    expect(standardAtmosphere(71_000).temperatureKelvin).toBeCloseTo(214.65, 1);
  });

  it("never runs out of air", () => {
    expect(standardAtmosphere(1e7).pressure).toBeGreaterThan(0);
    expect(standardAtmosphere(-500).pressure).toBe(1);
  });
});

describe("speedOfSound", () => {
  it("is 340 m/s on a standard day at sea level", () => {
    expect(speedOfSound(288.15)).toBeCloseTo(340.3, 0);
  });
});

describe("ramPressure", () => {
  it("recovers nothing at rest, and more the faster it goes", () => {
    expect(ramPressure(0)).toBe(1);
    expect(ramPressure(0.9)).toBeGreaterThan(ramPressure(0.5));
  });

  it("is isentropic below Mach 1, and loses some to the shocks above", () => {
    expect(ramPressure(0.8)).toBeCloseTo(1.524, 3);
    expect(ramPressure(2)).toBeLessThan((1 + 0.2 * 4) ** 3.5);
  });
});

describe("saturationPressure", () => {
  it("matches the tables", () => {
    expect(saturationPressure(273.15)).toBeCloseTo(611, -1);
    expect(saturationPressure(293.15)).toBeCloseTo(2339, -2);
    expect(saturationPressure(303.15)).toBeCloseTo(4246, -2);
  });

  it("is what dewPoint inverts", () => {
    for (const temperatureKelvin of [250, 273.15, 290, 310]) {
      expect(dewPoint(saturationPressure(temperatureKelvin))).toBeCloseTo(
        temperatureKelvin,
        6,
      );
    }
  });
});

describe("moistAir", () => {
  it("is at its dew point when saturated", () => {
    const air = moistAir(0, 1);

    expect(air.dewPointKelvin).toBeCloseTo(air.temperatureKelvin, 6);
  });

  it("holds more water on a hot day at the same humidity", () => {
    expect(moistAir(0, 0.8, 15).mixingRatio).toBeGreaterThan(
      moistAir(0, 0.8, -10).mixingRatio * 2,
    );
  });

  it("is lighter for being moist", () => {
    expect(moistAir(0, 1, 10).densityKilogramsPerCubicMeter).toBeLessThan(
      moistAir(0, 0, 10).densityKilogramsPerCubicMeter,
    );
  });
});
