import { describe, expect, it } from "vitest";
import {
  AIR_CP,
  AIR_GAS_CONSTANT,
  LATENT_HEAT,
  moistAir,
} from "@aeronautic/core";
import {
  CONDENSATION_TEXELS,
  cloudExtinction,
  condensate,
  condensationTable,
  moistest,
  saturationRatio,
} from "../src/condensation";

const humid = moistAir(0, 0.9, 10);

describe("condensate", () => {
  it("settles where the latent heat makes up for the expansion", () => {
    for (const altitudeMeters of [0, 5000, 12_000]) {
      const air = moistAir(altitudeMeters, 0.95, 10);

      for (const ratio of [0.3, 0.5, 0.7, 0.9]) {
        const parcel = condensate(ratio, air);
        const dryKelvin =
          air.temperatureKelvin * ratio ** (AIR_GAS_CONSTANT / AIR_CP);

        expect(parcel.liquid).toBeGreaterThan(0);
        expect(AIR_CP * (parcel.temperatureKelvin - dryKelvin)).toBeCloseTo(
          LATENT_HEAT * parcel.liquid,
          4,
        );
      }
    }
  });

  it("leaves unexpanded air as it is", () => {
    const parcel = condensate(1, humid);

    expect(parcel.liquid).toBe(0);
    expect(parcel.temperatureKelvin).toBeCloseTo(humid.temperatureKelvin);
  });

  it("condenses nothing until the expansion reaches the dew point", () => {
    // About 1.2 % of pressure per kelvin, near the ground
    const shortOfIt =
      1 -
      ((humid.temperatureKelvin - humid.dewPointKelvin) * AIR_CP) /
        (AIR_GAS_CONSTANT * humid.temperatureKelvin) /
        2;

    expect(condensate(shortOfIt, humid).liquid).toBe(0);
    expect(condensate(0.9, humid).liquid).toBeGreaterThan(0);
  });

  it("is warmer than the dry adiabat, for the latent heat", () => {
    const dry = humid.temperatureKelvin * 0.85 ** (AIR_GAS_CONSTANT / AIR_CP);

    expect(condensate(0.85, humid).temperatureKelvin).toBeGreaterThan(dry + 1);
  });

  it("makes cloud of a real cloud's water content", () => {
    // A tenth off the pressure of warm, humid air: grams per cubic metre
    const grams = condensate(0.9, humid).waterKilogramsPerCubicMeter * 1000;

    expect(grams).toBeGreaterThan(0.3);
    expect(grams).toBeLessThan(5);
  });

  it("makes more the deeper the expansion and the moister the air", () => {
    expect(condensate(0.8, humid).liquid).toBeGreaterThan(
      condensate(0.9, humid).liquid,
    );
    expect(condensate(0.9, humid, 1.05).liquid).toBeGreaterThan(
      condensate(0.9, humid).liquid,
    );
  });

  it("makes nothing in dry air", () => {
    expect(condensate(0.85, moistAir(0, 0.2, 10)).liquid).toBe(0);
  });
});

describe("condensationTable", () => {
  it("falls to nothing at one, over the range a wing reaches", () => {
    const table = condensationTable(humid);

    expect(table.length).toBe(CONDENSATION_TEXELS * 4);
    expect(table[(CONDENSATION_TEXELS - 1) * 4 + 1]).toBe(0);

    // Below about half an atmosphere's ratio the thinning air holds less per
    // cubic metre for all it condenses: the table is only monotonic above
    for (
      let texel = CONDENSATION_TEXELS / 2;
      texel < CONDENSATION_TEXELS;
      texel++
    ) {
      expect(table[texel * 4 + 1]).toBeLessThanOrEqual(
        table[(texel - 1) * 4 + 1],
      );
      expect(table[texel * 4]).toBeLessThanOrEqual(table[texel * 4 + 1]);
      expect(table[texel * 4 + 2]).toBeGreaterThanOrEqual(table[texel * 4 + 1]);
    }
  });
});

describe("moistest", () => {
  it("keeps the moistest patches short of saturation", () => {
    const air = moistAir(0, 0.97, 10);

    expect(air.relativeHumidity * moistest(air, 0.06)).toBeLessThan(1);
    expect(moistest(moistAir(0, 0.5, 10), 0.06)).toBeCloseTo(1.06);
  });

  it("condenses nothing in unexpanded air, however humid the day", () => {
    const air = moistAir(0, 0.99, 10);

    expect(condensate(1, air, moistest(air, 0.1)).liquid).toBe(0);
  });
});

describe("saturationRatio", () => {
  it("is nearer one the moister the air", () => {
    expect(saturationRatio(moistAir(0, 0.95, 10))).toBeGreaterThan(
      saturationRatio(moistAir(0, 0.6, 10)),
    );
  });
});

describe("cloudExtinction", () => {
  it("is a cloud's: tens of metres of visibility at a gram per cubic metre", () => {
    const perMeter = cloudExtinction(1e-3, 10e-6);

    expect(3.9 / perMeter).toBeGreaterThan(10);
    expect(3.9 / perMeter).toBeLessThan(100);
  });
});
