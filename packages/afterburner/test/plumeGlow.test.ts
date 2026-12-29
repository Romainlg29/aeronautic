import { describe, expect, it } from "vitest";
import { jetState } from "../src/jetState";
import { plumeGlow } from "../src/light/plumeGlow";
import {
  type AfterburnerPresetName,
  type AfterburnerSettings,
  resolveAfterburnerParams,
  resolveAfterburnerProfile,
} from "../src/presets";

const glowOf = (
  preset: AfterburnerPresetName,
  throttle: number,
  settings: AfterburnerSettings = {},
) => {
  const params = resolveAfterburnerParams(settings, preset);
  const profile = resolveAfterburnerProfile({}, preset);

  return plumeGlow(params, jetState(params, throttle, profile), profile);
};

// Each preset drawn from the side by the shader and its pixels added up: see
// "The light a plume throws" in docs/design/afterburner.md
const DRAWN: [AfterburnerPresetName, number, number, number][] = [
  ["afterburner", 0.308, 0.0652, 0.0309],
  ["rocket-kerolox", 50.3, 14, 1.1],
  ["rocket-hydrolox", 13.4, 9.28, 27.9],
  ["rocket-methalox", 9.74, 4.21, 31],
  ["solid-booster", 39, 13.7, 2.33],
  ["plasma", 6.52, 65.1, 85.6],
];

describe("plumeGlow", () => {
  it.each(DRAWN)("throws the light %s is drawn with", (preset, ...drawn) => {
    const { red, green, blue } = glowOf(preset, 1.1);

    for (const [index, light] of [red, green, blue].entries()) {
      expect(light / drawn[index]).toBeGreaterThan(0.8);
      expect(light / drawn[index]).toBeLessThan(1.25);
    }
  });

  it("throws next to none dry, and more the more of the burner is lit", () => {
    const [dry, low, full] = [1, 1.04, 1.1].map(
      (throttle) => glowOf("afterburner", throttle).red,
    );

    expect(dry).toBeLessThan(full * 1e-4);
    expect(low).toBeGreaterThan(dry);
    expect(full).toBeGreaterThan(low);
  });

  it("comes from aft of the nozzle, and further aft of a bigger one", () => {
    const small = glowOf("afterburner", 1.1);
    const big = glowOf("afterburner", 1.1, { nozzleRadiusMeters: 1 });

    expect(small.centerMeters).toBeGreaterThanOrEqual(small.halfLengthMeters);
    expect(big.centerMeters / small.centerMeters).toBeCloseTo(2, 0);
    expect(big.red).toBeGreaterThan(small.red * 4);
  });
});
