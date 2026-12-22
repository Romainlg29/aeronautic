import { describe, expect, it } from "vitest";
import {
  chromaticityRgb,
  ILLUMINANT_A_KELVIN,
  isAviationGreen,
  isAviationRed,
  isAviationWhite,
  LED_GREEN,
  LED_RED,
  planckian,
} from "../src/color";

const luminance = ([red, green, blue]: readonly [number, number, number]) =>
  0.2126 * red + 0.7152 * green + 0.0722 * blue;

describe("the lights' colours", () => {
  it("are in the rule's regions", () => {
    expect(isAviationRed(LED_RED)).toBe(true);
    expect(isAviationGreen(LED_GREEN)).toBe(true);
    expect(isAviationWhite(planckian(ILLUMINANT_A_KELVIN))).toBe(true);
    expect(isAviationWhite(planckian(6000))).toBe(true);

    expect(isAviationRed(LED_GREEN)).toBe(false);
    expect(isAviationGreen(LED_RED)).toBe(false);
    expect(isAviationWhite(LED_RED)).toBe(false);
  });

  // To the fits' accuracy, and to illuminant A's, defined with the old c₂ of
  // 1.435e-2 m K, so a blackbody of today's c₂ at 2848 K
  it("put illuminant A where the CIE does", () => {
    const [x, y] = planckian(ILLUMINANT_A_KELVIN);

    expect(x).toBeCloseTo(0.4476, 2);
    expect(y).toBeCloseTo(0.4074, 2);
  });
});

describe("chromaticityRgb", () => {
  it("gives D65 as white", () => {
    const [red, green, blue] = chromaticityRgb([0.3127, 0.329]);

    expect(red).toBeCloseTo(1, 3);
    expect(green).toBeCloseTo(1, 3);
    expect(blue).toBeCloseTo(1, 3);
  });

  it("keeps the luminance at one, out of gamut too", () => {
    for (const color of [LED_RED, LED_GREEN, planckian(ILLUMINANT_A_KELVIN)]) {
      const rgb = chromaticityRgb(color);

      expect(luminance(rgb)).toBeCloseTo(1, 3);
      expect(Math.min(...rgb)).toBeGreaterThanOrEqual(0);
    }
  });

  it("makes red red and green green", () => {
    const red = chromaticityRgb(LED_RED);
    const green = chromaticityRgb(LED_GREEN);

    expect(red[0]).toBeGreaterThan(red[1] + red[2]);
    expect(green[1]).toBeGreaterThan(green[0] + green[2]);
  });
});
