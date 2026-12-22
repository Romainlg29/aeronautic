import { describe, expect, it } from "vitest";
import {
  REFERENCE_TEMPERATURE_KELVIN,
  blackbodyLuminance,
  blackbodyRgb,
} from "../src/blackbody";

describe("blackbody", () => {
  it("has a luminance of one at the reference temperature", () => {
    expect(blackbodyLuminance(REFERENCE_TEMPERATURE_KELVIN)).toBeCloseTo(1, 3);
  });

  // Planck's law is steep in the visible: a few hundred kelvin is a decade
  it("climbs steeply with temperature", () => {
    expect(blackbodyLuminance(1500)).toBeLessThan(0.05);
    expect(blackbodyLuminance(2500)).toBeGreaterThan(10);
  });

  it("glows red when cool and whiter as it heats", () => {
    const [rCool, , bCool] = blackbodyRgb(1500);
    const [rHot, , bHot] = blackbodyRgb(5500);

    expect(bCool / rCool).toBeLessThan(0.05);
    expect(bHot / rHot).toBeGreaterThan(0.7);
  });
});
