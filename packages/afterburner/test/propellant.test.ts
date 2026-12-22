import { describe, expect, it } from "vitest";
import { equivalenceRatio, propellantEffects } from "../src/propellant";
import { AFTERBURNER_PRESETS, resolveAfterburnerParams } from "../src/presets";

describe("propellantEffects", () => {
  it("lands near the presets at their own mixes", () => {
    const kerolox = AFTERBURNER_PRESETS["rocket-kerolox"];
    const effects = propellantEffects(kerolox.propellant);

    expect(effects.sootPerMeter).toBeCloseTo(kerolox.params.sootPerMeter, 0);
    expect(effects.afterburningKelvin).toBeCloseTo(
      kerolox.params.afterburningKelvin,
      -2,
    );
  });

  it("burns clean and leaves nothing to burn at an even mix", () => {
    const even = propellantEffects({ fuel: "kerosene", mixtureRatio: 3.4 });

    expect(equivalenceRatio({ fuel: "kerosene", mixtureRatio: 3.4 })).toBe(1);
    expect(even.sootPerMeter).toBe(0);
    expect(even.afterburningKelvin).toBe(0);
  });

  it("makes no soot from hydrogen however rich", () => {
    expect(
      propellantEffects({ fuel: "hydrogen", mixtureRatio: 3 }).sootPerMeter,
    ).toBe(0);
  });

  it("makes less soot from methane than kerosene, as rich", () => {
    const methane = propellantEffects({ fuel: "methane", mixtureRatio: 2.8 });
    const kerosene = propellantEffects({
      fuel: "kerosene",
      mixtureRatio: 2.38,
    });

    expect(methane.sootPerMeter).toBeLessThan(kerosene.sootPerMeter);
  });
});

describe("resolveAfterburnerParams with a propellant", () => {
  it("gives a preset back unchanged at its own mix", () => {
    const own = resolveAfterburnerParams(undefined, "rocket-kerolox");
    const mixed = resolveAfterburnerParams(
      { propellant: AFTERBURNER_PRESETS["rocket-kerolox"].propellant },
      "rocket-kerolox",
    );

    expect(mixed.sootPerMeter).toBeCloseTo(own.sootPerMeter);
    expect(mixed.afterburningKelvin).toBeCloseTo(own.afterburningKelvin);
    expect(mixed.exitTemperatureKelvin).toBeCloseTo(own.exitTemperatureKelvin);
  });

  it("runs sootier and with more to burn, richer", () => {
    const own = resolveAfterburnerParams(undefined, "rocket-kerolox");
    const rich = resolveAfterburnerParams(
      { propellant: { fuel: "kerosene", mixtureRatio: 1.8 } },
      "rocket-kerolox",
    );

    expect(rich.sootPerMeter).toBeGreaterThan(own.sootPerMeter);
    expect(rich.afterburningKelvin).toBeGreaterThan(own.afterburningKelvin);
    expect(rich.exitTemperatureKelvin).toBeLessThan(own.exitTemperatureKelvin);
  });

  it("lets a param given outright win over the mix", () => {
    const params = resolveAfterburnerParams(
      { propellant: { fuel: "kerosene", mixtureRatio: 1.8 }, sootPerMeter: 1 },
      "rocket-kerolox",
    );

    expect(params.sootPerMeter).toBe(1);
  });
});
