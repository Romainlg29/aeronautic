import { describe, expect, it } from "vitest";
import { chromaticityRgb, planckian } from "../src/blackbody";

const luminance = ([red, green, blue]: readonly [number, number, number]) =>
  0.2126 * red + 0.7152 * green + 0.0722 * blue;

describe("planckian", () => {
  // To the fits' accuracy, and to illuminant A's, defined with the old c₂ of
  // 1.435e-2 m K, so a blackbody of today's c₂ at 2848 K
  it("puts illuminant A where the CIE does", () => {
    const [x, y] = planckian(2856);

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
    for (const color of [
      [0.7006, 0.2993],
      [0.1142, 0.8262],
      planckian(2856),
    ] as const) {
      const rgb = chromaticityRgb(color);

      expect(luminance(rgb)).toBeCloseTo(1, 3);
      expect(Math.min(...rgb)).toBeGreaterThanOrEqual(0);
    }
  });
});
