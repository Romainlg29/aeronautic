import { wake } from "@aeronautic/core";
import { describe, expect, it } from "vitest";
import { exhaustOffset } from "../src/wake";

const fighterWake = (loadFactor: number) =>
  wake(
    {
      massKilograms: 20_000,
      loadFactor,
      spanMeters: 14,
      airspeedMetersPerSecond: 250,
    },
    { densityKilogramsPerCubicMeter: 0.36, buoyancyRadiansPerSecond: 0.02 },
  );

describe("the exhaust in the wake", () => {
  it("is drawn in to its side's core", () => {
    const fighter = fighterWake(1);
    const [x, y, z] = exhaustOffset(fighter, [7, 0, 0.75], 30);

    expect(x).toBe(7);
    expect(y).toBeLessThan(-50);
    expect(z).toBeCloseTo(fighter.spacingMeters / 2, 2);

    expect(exhaustOffset(fighter, [7, 0, 0], 30)[2]).toBe(0);
  });

  it("rises with it, pushed negative", () => {
    expect(exhaustOffset(fighterWake(-2), [7, 0, 0.75], 5)[1]).toBeGreaterThan(
      0,
    );
  });
});
