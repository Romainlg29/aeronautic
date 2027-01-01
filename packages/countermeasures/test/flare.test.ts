import { describe, expect, it } from "vitest";
import { flameStrength } from "../src/flame";
import {
  airstreamShare,
  bandIntensity,
  burnTime,
  dragPerSpeed2,
  FLARE,
  flareLight,
  grainAt,
  flareAtPressure,
  grainLength,
  luminousPerBand,
  massRate,
  mixtureDensity,
  MTV_DENSITIES,
  MTV_FRACTIONS,
  terminalSpeed,
  trailColors,
} from "../src/flare";
import { bandRadiance, blackbodyLuminance } from "../src/graybody";

const mju7 = FLARE.mju7;

describe("the flame as a graybody", () => {
  // The candela's definition before 1979: a blackbody at platinum's
  // freezing point, 2042 K, is 60 cd/cm²
  it("is as bright as the old candela says at platinum's freezing point", () => {
    expect(blackbodyLuminance(2042) / 6e5).toBeCloseTo(1, 1);
  });

  it("gives a seeker's two bands about what MTV1 measures", () => {
    // Debnath et al. measure 179 and 149 W s/(sr g): 1.2. A graybody gives
    // the short band more; the long band's surplus is the CO₂'s
    const ratio =
      bandRadiance(1.8e-6, 2.6e-6, 2100) / bandRadiance(3e-6, 5e-6, 2100);

    expect(ratio).toBeGreaterThan(1.2);
    expect(ratio).toBeLessThan(1.8);
  });
});

describe("the MJU-7's grain", () => {
  it("is as dense as its mixture", () => {
    expect(mixtureDensity(MTV_FRACTIONS, MTV_DENSITIES)).toBeCloseTo(1906, 0);
  });

  it("fits its 8 inch case", () => {
    const length = grainLength(mju7);

    expect(length).toBeGreaterThan(0.1);
    expect(length).toBeLessThan(0.2032);
  });

  it("burns for about three seconds, under the five a flare lasts", () => {
    expect(burnTime(mju7)).toBeCloseTo(0.0226 / (2 * 3.86e-3), 6);
    expect(burnTime(mju7)).toBeLessThan(5);
  });

  it("is gone when its thinnest side is", () => {
    const grain = grainAt(mju7, burnTime(mju7));

    expect(grain.massKilograms).toBe(0);
    expect(grain.surfaceSquareMeters).toBe(0);
  });

  it("radiates its measured energy over its burn", () => {
    // ∫ I dt = E m: integrated finely, the burn's whole energy in the band
    const steps = 20_000;
    const span = burnTime(mju7);
    let energy = 0;
    let burnt = 0;

    for (let step = 0; step < steps; step++) {
      const grain = grainAt(mju7, ((step + 0.5) * span) / steps);

      energy += (bandIntensity(mju7, grain) * span) / steps;
      burnt += (massRate(mju7, grain) * span) / steps;
    }

    expect(burnt / mju7.massKilograms).toBeCloseTo(1, 3);
    expect(
      energy / (mju7.bandEnergyJoulesPerKilogramSteradian * mju7.massKilograms),
    ).toBeCloseTo(1, 3);
  });
});

describe("the MJU-7's flame", () => {
  const light = flareLight(mju7, grainAt(mju7, 0));

  it("is a few hundred thousand candela", () => {
    expect(light.intensityCandelas).toBeGreaterThan(1e5);
    expect(light.intensityCandelas).toBeLessThan(1e6);
  });

  it("is under a metre across, as an MTV flame is", () => {
    expect(light.radiusMeters).toBeGreaterThan(0.1);
    expect(light.radiusMeters * 2).toBeLessThan(1);
  });

  it("is as bright on its face as a graybody at its temperature", () => {
    const luminance =
      light.intensityCandelas / (Math.PI * light.radiusMeters ** 2);

    expect(luminance / (0.95 * blackbodyLuminance(2100))).toBeCloseTo(1, 6);
  });

  it("is brighter for the eye, hotter", () => {
    expect(
      luminousPerBand({ ...mju7, temperatureKelvin: 2200 }),
    ).toBeGreaterThan(luminousPerBand(mju7));
  });
});

describe("the MJU-7's flight", () => {
  it("is slowed hard at an aircraft's speed", () => {
    // About 760 m/s² at 250 m/s near sea level: some 77 g
    const k = dragPerSpeed2(mju7, grainAt(mju7, 0), 1.225);

    expect(k * 250 ** 2).toBeGreaterThan(600);
    expect(k * 250 ** 2).toBeLessThan(900);
  });

  it("falls at a few tens of metres a second", () => {
    expect(terminalSpeed(mju7, 1.225)).toBeGreaterThan(20);
    expect(terminalSpeed(mju7, 1.225)).toBeLessThan(40);
  });
});

describe("the MJU-7's flame in the airstream", () => {
  const grain = grainAt(mju7, 0);
  const still = flareLight(mju7, grain);

  it("is as tested when still", () => {
    expect(airstreamShare(mju7, 0)).toBe(1);
    expect(still.trailCandelas).toBe(0);
  });

  it("is halved at its half-light speed, and dimmer faster", () => {
    expect(airstreamShare(mju7, mju7.halfLightMetersPerSecond)).toBeCloseTo(
      0.5,
    );
    expect(airstreamShare(mju7, 250)).toBeLessThan(airstreamShare(mju7, 100));
  });

  it("leaves part of what is swept off in its trail", () => {
    const flown = flareLight(mju7, grain, { speedMetersPerSecond: 250 });
    const swept = still.intensityCandelas - flown.intensityCandelas;

    expect(flown.intensityCandelas).toBeLessThan(still.intensityCandelas);
    expect(flown.trailCandelas).toBeCloseTo(swept * mju7.trailShare);
    expect(flown.radiusMeters).toBeLessThan(still.radiusMeters);
  });
});

describe("the MJU-7 in thinner air", () => {
  it("is carried off less, its products swept by the air's mass", () => {
    // At 11 km the air is 0.297 times as dense: v½ is 505 m/s
    expect(airstreamShare(mju7, 250, 0.3639)).toBeCloseTo(
      1 / (1 + (250 * 0.3639) / (mju7.halfLightMetersPerSecond * 1.225)),
    );
    expect(airstreamShare(mju7, 250, 0.3639)).toBeGreaterThan(
      airstreamShare(mju7, 250),
    );
  });

  it("burns slower, as MTV's rate goes with the pressure", () => {
    const high = flareAtPressure(mju7, 22_632);

    expect(
      high.burnRateMetersPerSecond / mju7.burnRateMetersPerSecond,
    ).toBeCloseTo((22_632 / 101_325) ** 0.094, 6);
    expect(flareAtPressure(mju7, 101_325).burnRateMetersPerSecond).toBeCloseTo(
      mju7.burnRateMetersPerSecond,
      12,
    );
  });
});

describe("the MJU-7's flame over its burn", () => {
  const burnSeconds = burnTime(mju7);

  it("catches, burns in full and dies down", () => {
    expect(flameStrength(mju7, 0, burnSeconds)).toBe(0);
    expect(flameStrength(mju7, mju7.riseSeconds / 2, burnSeconds)).toBe(0.5);
    expect(flameStrength(mju7, 1, burnSeconds)).toBe(1);
    expect(
      flameStrength(mju7, burnSeconds - mju7.fadeSeconds / 2, burnSeconds),
    ).toBeCloseTo(0.5);
    expect(flameStrength(mju7, burnSeconds, burnSeconds)).toBe(0);
  });

  it("has no light to give outside it", () => {
    expect(flameStrength(mju7, -1, burnSeconds)).toBe(0);
    expect(flameStrength(mju7, burnSeconds + 1, burnSeconds)).toBe(0);
  });
});

describe("the MJU-7's trail as it cools", () => {
  const colors = trailColors(
    mju7,
    (temperatureKelvin) => [temperatureKelvin, 0, 0],
    3,
    6,
  );

  it("starts at the flame's temperature", () => {
    expect(colors[0]).toBeCloseTo(mju7.temperatureKelvin, 0);
  });

  it("is as hot as a graybody a third of an e-fold dimmer at each step", () => {
    for (let step = 1; step <= 6; step++) {
      expect(colors[step * 3]).toBeLessThan(colors[(step - 1) * 3]);
      expect(
        blackbodyLuminance(colors[step * 3]) /
          blackbodyLuminance(mju7.temperatureKelvin),
      ).toBeCloseTo(Math.exp(-step / 2), 4);
    }
  });
});
