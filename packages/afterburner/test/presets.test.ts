import { Color } from "three";
import { describe, expect, it } from "vitest";
import {
  AFTERBURNER_PRESETS,
  resolveAfterburnerParams,
  resolveAfterburnerProfile,
  resolveAfterburnerQuality,
} from "../src/presets";
import {
  defaultAfterburnerParams,
  defaultAfterburnerProfile,
  defaultAfterburnerQuality,
} from "../src/types";

describe("resolveAfterburnerParams", () => {
  it("returns the defaults when given nothing", () => {
    expect(resolveAfterburnerParams()).toEqual(defaultAfterburnerParams());
  });

  it("overrides only what it is given", () => {
    const params = resolveAfterburnerParams({ exitMach: 2 });

    expect(params.exitMach).toBe(2);
    expect(params.gamma).toBe(defaultAfterburnerParams().gamma);
  });

  it("takes colours in any form three does", () => {
    const params = resolveAfterburnerParams({ bandColor: "#ff0000" });

    expect(params.bandColor).toBeInstanceOf(Color);
    expect(params.bandColor.getHexString()).toBe("ff0000");
  });

  it("starts from a preset", () => {
    const params = resolveAfterburnerParams(undefined, "rocket-hydrolox");

    expect(params.sootPerMeter).toBe(0);
    expect(params.nozzleRadiusMeters).toBe(
      AFTERBURNER_PRESETS["rocket-hydrolox"].params.nozzleRadiusMeters,
    );
  });

  // Everything else about the plume's size comes out of the nozzle radius
  // through the physics, so the haze is the one length left to carry along
  it("scales a preset's haze with its nozzle", () => {
    const base = resolveAfterburnerParams(undefined, "rocket-kerolox");
    const big = resolveAfterburnerParams(
      { nozzleRadiusMeters: base.nozzleRadiusMeters * 2 },
      "rocket-kerolox",
    );

    expect(big.refractionMeters).toBeCloseTo(base.refractionMeters * 2);
    expect(big.exitMach).toBe(base.exitMach);
  });

  it("does not scale a length given explicitly", () => {
    const params = resolveAfterburnerParams(
      { nozzleRadiusMeters: 2, refractionMeters: 0.01 },
      "afterburner",
    );

    expect(params.refractionMeters).toBe(0.01);
  });

  it("never shares colour objects between calls", () => {
    const first = resolveAfterburnerParams(undefined, "plasma");
    const second = resolveAfterburnerParams(undefined, "plasma");

    expect(first.bandColor).not.toBe(second.bandColor);
  });
});

describe("resolveAfterburnerProfile", () => {
  it("fills in from the defaults, under the default preset", () => {
    expect(resolveAfterburnerProfile()).toEqual({
      ...defaultAfterburnerProfile(),
      ...AFTERBURNER_PRESETS["afterburner-turbulent"].profile,
    });
  });

  it("layers the preset under the input", () => {
    const profile = resolveAfterburnerProfile(
      { spreadScale: 0.5 },
      "rocket-kerolox",
    );

    expect(profile.burnerThreshold).toBe(0);
    expect(profile.spreadScale).toBe(0.5);
  });
});

describe("resolveAfterburnerQuality", () => {
  it("defaults to high", () => {
    expect(resolveAfterburnerQuality()).toEqual(defaultAfterburnerQuality());
  });

  it("takes a name", () => {
    expect(resolveAfterburnerQuality("low").turbulenceOctaves).toBe(1);
  });

  it("holds the counts in range", () => {
    const quality = resolveAfterburnerQuality({
      nearSteps: 10.4,
      midSteps: 40,
      turbulenceOctaves: 9,
    });

    expect(quality).toEqual({
      nearSteps: 10,
      midSteps: 10,
      turbulenceOctaves: 3,
      lights: 1,
    });
  });
});

describe("AFTERBURNER_PRESETS", () => {
  it("only names params and profile keys that exist", () => {
    const params = Object.keys(defaultAfterburnerParams());
    const profile = Object.keys(defaultAfterburnerProfile());

    for (const preset of Object.values(AFTERBURNER_PRESETS)) {
      for (const key of Object.keys(preset.params)) {
        expect(params).toContain(key);
      }

      for (const key of Object.keys(preset.profile)) {
        expect(profile).toContain(key);
      }
    }
  });
});
