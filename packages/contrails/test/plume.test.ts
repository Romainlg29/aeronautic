import { moistAir, type MoistAir } from "@aeronautic/core";
import { describe, expect, it } from "vitest";
import { iceHumidity } from "../src/ice";
import {
  ageAtDilution,
  dilution,
  extinctionEfficiency,
  mixingSlope,
  plumeAt,
  plumeFormation,
  schmidtAppleman,
} from "../src/plume";
import { CONTRAIL_FUEL } from "../src/types";

const kerosene = CONTRAIL_FUEL.kerosene;
const efficiency = 0.3;

/**
 * Schumann's (1996) fit for the tangent point, in kelvin.
 * @param slope The mixing line's slope, Pa/K
 * @returns T_LM
 */
const schumannTangent = (slope: number) => {
  const logarithm = Math.log(slope - 0.053);

  return 273.15 - 46.46 + 9.43 * logarithm + 0.72 * logarithm * logarithm;
};

const plume = (age: number, air: MoistAir) =>
  plumeAt(
    age,
    {
      fuelPerMeterKilograms: 1e-3,
      efficiency,
      formation: plumeFormation(air, kerosene, efficiency),
    },
    air,
    kerosene,
  );

describe("dilution", () => {
  it("is Schumann et al.'s 7000 t^0.8, and inverts", () => {
    expect(dilution(1)).toBeCloseTo(7000, 6);
    expect(dilution(10)).toBeCloseTo(7000 * 10 ** 0.8, 3);
    expect(ageAtDilution(dilution(3.7))).toBeCloseTo(3.7, 6);
  });
});

describe("the Schmidt–Appleman criterion", () => {
  it("has Schumann's slope: 1.64 Pa/K for kerosene at 250 hPa, η = 0.3", () => {
    expect(mixingSlope(25_000, kerosene, 0.3)).toBeCloseTo(1.64, 1);
  });

  it("finds Schumann's tangent point", () => {
    for (const pressure of [20_000, 25_000, 30_000]) {
      const air = { ...moistAir(10_000, 0, 0), pressurePascals: pressure };
      const criterion = schmidtAppleman(air, kerosene, efficiency);

      expect(criterion.tangentKelvin).toBeCloseTo(
        schumannTangent(criterion.slopePascalsPerKelvin),
        0,
      );
    }
  });

  it("forms at 11 km on a standard day, not on one 20 K warmer", () => {
    expect(schmidtAppleman(moistAir(11_000, 0.3, 0), kerosene, 0.3).forms).toBe(
      true,
    );
    expect(
      schmidtAppleman(moistAir(11_000, 0.3, 20), kerosene, 0.3).forms,
    ).toBe(false);
  });

  it("forms in warmer air for hydrogen, and for a more efficient engine", () => {
    const air = moistAir(10_000, 0.3, 0);
    const threshold = schmidtAppleman(air, kerosene, 0.3).thresholdKelvin;

    expect(
      schmidtAppleman(air, CONTRAIL_FUEL.hydrogen, 0.3).thresholdKelvin,
    ).toBeGreaterThan(threshold + 5);
    expect(schmidtAppleman(air, kerosene, 0.4).thresholdKelvin).toBeGreaterThan(
      threshold,
    );
  });

  it("agrees with the plume followed out", () => {
    for (const offset of [-10, 0, 3, 6, 10, 20]) {
      const air = moistAir(11_000, 0.4, offset);

      expect(Number.isFinite(plumeFormation(air, kerosene, 0.3).dilution)).toBe(
        schmidtAppleman(air, kerosene, 0.3).forms,
      );
    }
  });
});

describe("the plume", () => {
  it("forms a fraction of a second behind the engine, and freezes", () => {
    const formation = plumeFormation(moistAir(11_000, 0.66, 0), kerosene, 0.3);
    const age = ageAtDilution(formation.dilution);

    expect(age).toBeGreaterThan(0.02);
    expect(age).toBeLessThan(1);
    expect(formation.freezeDilution).toBeGreaterThanOrEqual(formation.dilution);
    expect(Number.isFinite(formation.freezeDilution)).toBe(true);
  });

  it("is clear before it forms", () => {
    expect(plume(0.01, moistAir(11_000, 0.66, 0)).extinctionMeters).toBe(0);
  });

  it("lasts in air supersaturated over ice, and fades in dry air", () => {
    const wet = moistAir(11_000, 0.66, 0);
    const dry = moistAir(11_000, 0.3, 0);

    expect(iceHumidity(wet)).toBeGreaterThan(1);
    expect(iceHumidity(dry)).toBeLessThan(1);

    expect(plume(1, dry).extinctionMeters).toBeGreaterThan(0);
    expect(plume(300, dry).extinctionMeters).toBe(0);
    expect(plume(1800, wet).extinctionMeters).toBeGreaterThan(
      plume(1, wet).extinctionMeters,
    );
  });

  it("spreads as the air it mixes with: σ grows as t^0.4", () => {
    const air = moistAir(11_000, 0.66, 0);
    const ratio = plume(100, air).sigmaMeters / plume(1, air).sigmaMeters;

    expect(ratio).toBeCloseTo(100 ** 0.4, 0);
  });

  it("has micron crystals, and an optical depth near one when young", () => {
    const young = plume(1, moistAir(11_000, 0.66, 0));
    const tau =
      young.extinctionMeters / (Math.sqrt(2 * Math.PI) * young.sigmaMeters);

    expect(young.crystalRadiusMeters).toBeGreaterThan(0.2e-6);
    expect(young.crystalRadiusMeters).toBeLessThan(5e-6);
    expect(tau).toBeGreaterThan(0.1);
    expect(tau).toBeLessThan(5);
  });
});

describe("extinction efficiency", () => {
  it("tends to two for large particles, and to nothing for small", () => {
    expect(extinctionEfficiency(1e-3)).toBeCloseTo(2, 2);
    expect(extinctionEfficiency(1e-9)).toBeLessThan(1e-3);
  });
});
