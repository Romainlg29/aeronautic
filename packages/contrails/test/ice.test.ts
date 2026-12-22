import { moistAir } from "@aeronautic/core";
import { describe, expect, it } from "vitest";
import {
  humidityOverWater,
  iceHumidity,
  iceSaturationPressure,
  waterSaturationPressure,
} from "../src/ice";
import { defaultContrailAir } from "../src/types";

describe("saturation over ice and water", () => {
  it("meets at the triple point, 611.657 Pa", () => {
    expect(waterSaturationPressure(273.16)).toBeCloseTo(611.657, 2);
    expect(iceSaturationPressure(273.16)).toBeCloseTo(611.657, 2);
  });

  it("holds less over ice than over supercooled water", () => {
    for (const temperature of [200, 220, 240, 260]) {
      expect(iceSaturationPressure(temperature)).toBeLessThan(
        waterSaturationPressure(temperature),
      );
    }
  });

  it("matches Murphy and Koop's table at -50 °C: 3.94 Pa over ice", () => {
    expect(iceSaturationPressure(223.15)).toBeCloseTo(3.94, 1);
  });
});

describe("humidity over ice", () => {
  it("is supersaturated in the default air, so its contrail persists", () => {
    const { altitudeMeters, relativeHumidity, temperatureOffsetKelvin } =
      defaultContrailAir();
    const humidity = iceHumidity(
      moistAir(altitudeMeters, relativeHumidity, temperatureOffsetKelvin),
    );

    expect(humidity).toBeGreaterThan(1.05);
    expect(humidity).toBeLessThan(1.2);
  });

  it("turns back into the humidity over water it came from", () => {
    const air = moistAir(10_000, 0.5, 0);

    expect(
      humidityOverWater(iceHumidity(air), air.temperatureKelvin),
    ).toBeCloseTo(0.5, 3);
  });
});
