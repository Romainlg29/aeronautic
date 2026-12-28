import { speedOfSound, standardAtmosphere } from "@aeronautic/core";
import { describe, expect, it } from "vitest";
import { createBoomWave } from "../src/boom/boomWave";
import { sonicBoom } from "../src/boom/sonicBoom";

const PASCALS_PER_PSF = 47.88;

/** An aircraft level overhead, heard at sea level, or so far off. */
const overhead = (
  [lengthMeters, crossSectionSquareMeters, massKilograms]: readonly [
    number,
    number,
    number,
  ],
  mach: number,
  altitudeMeters: number,
  missMeters = altitudeMeters,
) => {
  const air = standardAtmosphere(altitudeMeters);

  return sonicBoom(
    { lengthMeters, crossSectionSquareMeters, massKilograms },
    {
      mach,
      pressurePascals: air.pressurePascals,
      soundMetersPerSecond: speedOfSound(air.temperatureKelvin),
      heardPressurePascals: 101_325,
      missMeters,
      liftNewtons: massKilograms * 9.81,
    },
  );
};

const FIGHTER = [15, 2.5, 12_000] as const;

describe("sonicBoom", () => {
  // NASA's fact sheet FS-016, on the ground, which doubles the pressure
  it.each([
    { name: "SR-71", of: [32.7, 9, 50_000], mach: 3, up: 24_400, psf: 0.9 },
    { name: "Concorde", of: [62, 16, 130_000], mach: 2, up: 15_850, psf: 1.94 },
    { name: "F-104", of: [16.7, 2.5, 8500], mach: 1.93, up: 14_600, psf: 0.8 },
    { name: "Shuttle", of: [37, 35, 90_000], mach: 1.5, up: 18_300, psf: 1.25 },
  ] as const)(
    "is within 30 % of the $name's, as measured",
    ({ of, mach, up, psf }) => {
      const { overpressurePascals } = overhead(of, mach, up);
      const share = (2 * overpressurePascals) / PASCALS_PER_PSF / psf;

      expect(share).toBeGreaterThan(0.7);
      expect(share).toBeLessThan(1.3);
    },
  );

  it("weakens and lengthens with the distance", () => {
    const near = overhead(FIGHTER, 1.5, 100, 5000);
    const far = overhead(FIGHTER, 1.5, 100, 20_000);

    // An N wave's strength falls as the distance to the power three quarters
    expect(near.overpressurePascals / far.overpressurePascals).toBeCloseTo(
      4 ** 0.75,
      0,
    );
    expect(far.durationSeconds).toBeGreaterThan(near.durationSeconds);
  });

  it("is never shorter than the aircraft takes to go by", () => {
    const { durationSeconds } = overhead(FIGHTER, 1.2, 100, 1);

    expect(durationSeconds).toBeGreaterThan(15 / (1.2 * 340));
  });

  it("is nothing slower than sound", () => {
    expect(overhead(FIGHTER, 0.99, 1000).overpressurePascals).toBe(0);
  });
});

describe("createBoomWave", () => {
  it("goes up at once, down as far, and leaves the air as it was", () => {
    const wave = createBoomWave(
      { overpressurePascals: 100, durationSeconds: 0.1 },
      48_000,
    );
    const peak = wave.indexOf(Math.max(...wave));
    const trough = wave.indexOf(Math.min(...wave));

    expect(wave[peak]).toBeGreaterThan(0.9);
    expect(wave[trough]).toBeCloseTo(-wave[peak]);
    expect((trough - peak) / 48_000).toBeCloseTo(0.1, 1);
    expect(wave[0]).toBeCloseTo(0, 3);
    expect(wave.at(-1)).toBeCloseTo(0, 3);
    expect(wave.reduce((sum, value) => sum + value, 0)).toBeCloseTo(0, 1);
  });
});
