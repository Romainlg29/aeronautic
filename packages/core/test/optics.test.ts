import { describe, expect, it } from "vitest";
import { exposureEv100 } from "../src/exposure";
import {
  GLARE_MAX_DEGREES,
  glareCore,
  glarePsf,
  glareRadius,
  glareScattered,
} from "../src/glare";
import {
  densityRatio,
  extinction,
  KOSCHMIEDER,
  transmission,
} from "../src/haze";

const young = { ageYears: 25, pigmentation: 0.5 };

describe("the glare", () => {
  it("is the CIE's equation", () => {
    // At 1°, 10 + (5 + 0.05) (1 + (25/62.5)⁴) + 0.00125
    expect(glarePsf(1, young)).toBeCloseTo(
      10 + 5.05 * (1 + 0.4 ** 4) + 0.00125,
      9,
    );
  });

  it("grows with age", () => {
    expect(glarePsf(5, { ...young, ageYears: 70 })).toBeGreaterThan(
      glarePsf(5, young) * 2,
    );
  });

  it("scatters a share of the light, and keeps the rest in the disc", () => {
    const scattered = glareScattered(young);

    expect(scattered).toBeGreaterThan(0.1);
    expect(scattered).toBeLessThan(0.5);

    // The disc carries the rest: its luminance over its solid angle
    const radius = (0.1 * Math.PI) / 180;

    expect(glareCore(young) * 2 * Math.PI * (1 - Math.cos(radius))).toBeCloseTo(
      1 - scattered,
      9,
    );
  });

  it("is drawn out to where it falls to the floor", () => {
    const radius = glareRadius(1e-3, 1e-3, young);

    expect(glarePsf(radius, young) * 1e-3).toBeCloseTo(1e-3, 6);
    expect(glareRadius(1e3, 1e-6, young)).toBe(GLARE_MAX_DEGREES);
  });
});

describe("the haze", () => {
  it("is as thick as the visibility says, at 550 nm", () => {
    const air = extinction(10_000);

    expect(air.rayleigh[1] + air.aerosol[1]).toBeCloseTo(KOSCHMIEDER / 10_000);

    // Contrast falls to 2 % at the visibility
    expect(transmission(air, 10_000)[1]).toBeCloseTo(0.02, 6);
  });

  it("reddens a light far off", () => {
    const [red, green, blue] = transmission(extinction(23_000), 10_000);

    expect(red).toBeGreaterThan(green);
    expect(green).toBeGreaterThan(blue);
  });

  it("thins with height", () => {
    expect(densityRatio(0)).toBeCloseTo(1, 6);
    expect(densityRatio(11_000)).toBeCloseTo(0.2971, 3);
  });
});

describe("exposureEv100", () => {
  it("draws the luminance that fills the sensor as one", () => {
    expect(exposureEv100(0) * 1.2).toBeCloseTo(1, 12);
    expect(exposureEv100(15) / exposureEv100(14)).toBeCloseTo(0.5, 12);
  });
});
