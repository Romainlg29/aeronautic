import { speedOfSound, standardAtmosphere } from "@aeronautic/core";
import { describe, expect, it } from "vitest";
import { type BoomShape, plainShape } from "../src/boom/boomShape";
import { boomSampleRate, createBoomWave } from "../src/boom/boomWave";
import { shapedBoom, type ShapedBoom, sonicBoom } from "../src/boom/sonicBoom";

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

  it("lasts as long as the aircraft takes to go by, right beside it", () => {
    const { durationSeconds } = overhead(FIGHTER, 1.2, 100, 1);

    expect((durationSeconds * 1.2 * 340) / 15).toBeCloseTo(1, 0);
  });

  it("is nothing slower than sound", () => {
    expect(overhead(FIGHTER, 0.99, 1000).overpressurePascals).toBe(0);
  });
});

describe("sonicBoom, far off", () => {
  it("goes to Whitham's N wave far off", () => {
    const [mach, miss] = [2, 200_000];
    const { overpressurePascals, durationSeconds } = sonicBoom(
      { lengthMeters: 15, crossSectionSquareMeters: 2.5, massKilograms: 0 },
      {
        mach,
        pressurePascals: 1e5,
        soundMetersPerSecond: 340,
        heardPressurePascals: 1e5,
        missMeters: miss,
        liftNewtons: 0,
      },
    );
    const beta = Math.sqrt(mach ** 2 - 1);
    // The F function of a parabola's areas, added up to where it is highest
    const at = (share: number) =>
      share ** 1.5 *
      (8 / 3 - (32 / 5) * share + (128 / 35) * share ** 2) *
      ((16 * 2.5) / (2 * Math.PI * Math.sqrt(15)));
    const strength = Math.max(
      ...Array.from({ length: 1000 }, (_strength, step) => at(step / 1000)),
    );
    const steepening = (2.4 * mach ** 4) / (Math.SQRT2 * beta ** 1.5);
    const pascals =
      ((2 ** 0.25 * 1.4) / Math.sqrt(2.4)) *
      beta ** 0.25 *
      Math.sqrt(strength) *
      miss ** -0.75 *
      1e5;
    const seconds =
      (2 * Math.sqrt(2 * steepening * strength) * miss ** 0.25) / (mach * 340);

    expect(overpressurePascals / pascals).toBeCloseTo(1, 1);
    expect(durationSeconds / seconds).toBeCloseTo(1, 1);
  });
});

/** A body that swells twice, as one with a wing far aft does. */
const twice = (): BoomShape => {
  const places = 61;
  const areasSquareMeters = Float32Array.from(
    { length: places },
    (_area, place) =>
      place < 30
        ? 2 * (place / 30) ** 2 * (3 - place / 15)
        : 2 + 6 * Math.sin((Math.PI * (place - 30)) / 30) ** 2,
  );

  areasSquareMeters.fill(0, places - 1);

  return {
    machs: Float32Array.of(1.2, 2),
    directionsRadians: Float32Array.of(0, Math.PI),
    lengthsMeters: Float32Array.of(20, 20, 20, 20),
    areasSquareMeters: Float32Array.from(
      [1, 1, 1, 1.5].flatMap((share) =>
        Array.from(areasSquareMeters, (area) => area * share),
      ),
    ),
    liftShares: new Float32Array(4 * places),
  };
};

const flownPast = (
  missMeters: number,
  { mach = 1.5, directionRadians = 0 } = {},
) =>
  shapedBoom(twice(), {
    mach,
    pressurePascals: 1e5,
    soundMetersPerSecond: 340,
    heardPressurePascals: 1e5,
    missMeters,
    liftNewtons: 0,
    directionRadians,
  });

/** How many times the pressure jumps up. */
const shocks = (boom: ShapedBoom) => {
  const wave = createBoomWave(boom, 48_000);
  let count = 0;
  let from = 0;

  for (let at = 1; at < wave.length; at++) {
    if (wave[at] > wave[at - 1]) continue;
    if (wave[at - 1] - wave[from] > 0.1) count++;

    from = at;
  }

  return count;
};

describe("a captured shape's boom", () => {
  it("has a shock for each swelling up close, and two far off", () => {
    expect(shocks(flownPast(60))).toBeGreaterThan(2);
    expect(shocks(flownPast(20_000))).toBe(2);
  });

  it("is heard by the Mach number and the side it leaves for", () => {
    const at = (mach: number, directionRadians: number) =>
      flownPast(3000, { mach, directionRadians }).overpressurePascals;

    expect(at(1.2, Math.PI)).toBeCloseTo(at(1.2, 0));
    expect(at(2, Math.PI)).toBeGreaterThan(1.1 * at(2, 0));
    expect(at(2, Math.PI / 2)).toBeGreaterThan(at(2, 0));
    expect(at(2, Math.PI / 2)).toBeLessThan(at(2, Math.PI));
  });
});

const aircraftFarOff = () =>
  shapedBoom(
    plainShape({
      lengthMeters: 15,
      crossSectionSquareMeters: 2.5,
      massKilograms: 0,
    }),
    {
      mach: 1.5,
      pressurePascals: 1e5,
      soundMetersPerSecond: 340,
      heardPressurePascals: 1e5,
      missMeters: 5000,
      liftNewtons: 0,
      directionRadians: 0,
    },
  );

describe("createBoomWave", () => {
  it("goes up at once, down as far, and leaves the air as it was", () => {
    const boom = aircraftFarOff();
    const wave = createBoomWave(boom, 48_000);
    const peak = wave.indexOf(Math.max(...wave));
    const trough = wave.indexOf(Math.min(...wave));

    expect(wave[peak]).toBeGreaterThan(0.9);
    expect(wave[trough]).toBeCloseTo(-wave[peak], 0);
    expect((trough - peak) / 48_000 / boom.durationSeconds).toBeCloseTo(1, 1);
    expect(wave[0]).toBeCloseTo(0, 3);
    expect(wave.at(-1)).toBeCloseTo(0, 3);
  });

  it("is written out no finer than its shocks need", () => {
    const boom = aircraftFarOff();

    expect(boomSampleRate(boom, 48_000)).toBeLessThan(24_000);
    expect(boomSampleRate({ ...boom, overpressurePascals: 5000 }, 48_000)).toBe(
      48_000,
    );
  });
});
