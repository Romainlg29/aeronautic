import { describe, expect, it } from "vitest";
import {
  buoyancyFrequency,
  exhaustOffset,
  linkTime,
  wake,
  wakeDescent,
} from "../src/wake";

// An A330 at cruise: 200 t, 60 m, 0.41 kg/m³, 240 m/s
const airlinerWake = () =>
  wake(
    {
      massKilograms: 200_000,
      loadFactor: 1,
      spanMeters: 60,
      airspeedMetersPerSecond: 240,
    },
    {
      densityKilogramsPerCubicMeter: 0.41,
      buoyancyRadiansPerSecond: buoyancyFrequency(10_500),
    },
  );

const fighterWake = (loadFactor: number, airspeedMetersPerSecond: number) =>
  wake(
    {
      massKilograms: 20_000,
      loadFactor,
      spanMeters: 14,
      airspeedMetersPerSecond,
    },
    {
      densityKilogramsPerCubicMeter: 0.36,
      buoyancyRadiansPerSecond: buoyancyFrequency(11_000),
    },
  );

describe("the wake", () => {
  it("has an isothermal stratosphere's buoyancy frequency, g / √(cp T)", () => {
    expect(buoyancyFrequency(15_000)).toBeCloseTo(0.021, 3);
    expect(buoyancyFrequency(8000)).toBeCloseTo(0.0116, 3);
  });

  it("of an airliner sinks a couple of metres a second, a hundred-odd metres in all", () => {
    const airliner = airlinerWake();

    expect(airliner.circulationSquareMetersPerSecond).toBeGreaterThan(400);
    expect(airliner.circulationSquareMetersPerSecond).toBeLessThan(600);
    expect(airliner.descentMetersPerSecond).toBeGreaterThan(1.2);
    expect(airliner.descentMetersPerSecond).toBeLessThan(2.5);

    const final = wakeDescent(airliner, 1e4);

    expect(final).toBeGreaterThan(80);
    expect(final).toBeLessThan(250);
    expect(wakeDescent(airliner, 1e5)).toBe(final);
  });

  it("draws the exhaust in to its side's core", () => {
    const fighter = fighterWake(1, 250);
    const [x, y, z] = exhaustOffset(fighter, [7, 0, 0.75], 30);

    expect(x).toBe(7);
    expect(y).toBeLessThan(-50);
    expect(z).toBeCloseTo(fighter.spacingMeters / 2, 2);

    expect(exhaustOffset(fighter, [7, 0, 0], 30)[2]).toBe(0);
  });

  it("links in Crow and Bate's time, continuous across Sarpkaya's fits", () => {
    expect(linkTime(0)).toBe(9);
    expect(linkTime(0.001)).toBeCloseTo(9, 1);
    expect(linkTime(0.0121)).toBeCloseTo(7, 1);
    expect(linkTime(0.0122)).toBeCloseTo(7, 1);
    expect(linkTime(0.2534)).toBeCloseTo(2.25, 1);
    expect(linkTime(0.2536)).toBeCloseTo(2.25, 1);
    expect(linkTime(1)).toBeCloseTo(0.8039, 4);
  });

  it("of an airliner lives minutes in the upper troposphere", () => {
    // Unterstrasser's A340: b₀ 47.3 m, w₀ 1.55 m/s, linking near 3 minutes
    const airliner = airlinerWake();

    expect(airliner.lifetimeSeconds).toBeGreaterThan(150);
    expect(airliner.lifetimeSeconds).toBeLessThan(300);
  });

  it("pulled hard, lives briefly and sinks a few spacings, not hundreds of metres", () => {
    const gentle = fighterWake(1, 250);
    const hard = fighterWake(9, 300);

    expect(hard.lifetimeSeconds).toBeLessThan(gentle.lifetimeSeconds / 4);

    const sunk = wakeDescent(hard, 60);

    expect(sunk).toBe(wakeDescent(hard, hard.lifetimeSeconds));
    expect(sunk / hard.spacingMeters).toBeGreaterThan(3);
    expect(sunk / hard.spacingMeters).toBeLessThan(12);
  });

  it("pushed negative, rises", () => {
    const pushed = fighterWake(-2, 250);

    expect(pushed.descentMetersPerSecond).toBeLessThan(0);
    expect(wakeDescent(pushed, 5)).toBeLessThan(0);
    expect(exhaustOffset(pushed, [7, 0, 0.75], 5)[1]).toBeGreaterThan(0);
  });
});
