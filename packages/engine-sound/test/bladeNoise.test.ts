import { describe, expect, it } from "vitest";
import { besselFunction } from "../src/blades/besselFunction";
import {
  createBladeNoise,
  propellerNoise,
  rotorNoise,
  rushSpectrum,
} from "../src/physics";

const STILL_AIR = {
  densityKilogramsPerCubicMeter: 1.228,
  soundMetersPerSecond: 344,
  airspeedMetersPerSecond: 0,
};

/** NASA TM 80200's first example: a large helicopter hovering, 61.6 m off */
const MAIN_ROTOR = {
  radiusMeters: 9.45,
  blades: 5,
  chordMeters: 18.58 / (5 * 9.45),
  rotorSpeedRadiansPerSecond: 7 * Math.PI,
  thrustNewtons: 69_420,
  shaftPowerWatts: 900_000,
};
const FROM_THE_GROUND = {
  axisCosine: -Math.sin((5 * Math.PI) / 180),
  flightCosine: 0,
};
const SPREAD = 20 * Math.log10(61.6);

describe("a helicopter's rotor, heard", () => {
  const noise = rotorNoise(
    MAIN_ROTOR,
    STILL_AIR,
    FROM_THE_GROUND,
    createBladeNoise(),
  );

  it("passes its blades at 17.5 Hz", () => {
    expect(noise.passingHertz).toBeCloseTo(17.5);
  });

  it.each([
    [0, 85],
    [1, 79.5],
    [2, 76],
    [3, 73],
  ])("is within 3.5 dB of the measured harmonic %i", (index, measured) => {
    const level = noise.harmonicDecibels[index] - SPREAD;

    expect(Math.abs(level - measured)).toBeLessThan(3.5);
  });

  it("rushes as loud and as high as the report's own sum", () => {
    // 84.5 dB before the bands' share, and a peak of 289 Hz
    expect(noise.rushDecibels - SPREAD).toBeCloseTo(84.5, 0);
    expect(noise.rushHertz).toBeCloseTo(289, -1);
  });

  it("is silent stopped, and fainter slower", () => {
    const slow = rotorNoise(
      { ...MAIN_ROTOR, rotorSpeedRadiansPerSecond: 8 },
      STILL_AIR,
      FROM_THE_GROUND,
      createBladeNoise(),
    );

    expect(slow.harmonicDecibels[0]).toBeLessThan(noise.harmonicDecibels[0]);

    const stopped = rotorNoise(
      { ...MAIN_ROTOR, rotorSpeedRadiansPerSecond: 0 },
      STILL_AIR,
      FROM_THE_GROUND,
      createBladeNoise(),
    );

    expect(stopped.harmonicDecibels[0]).toBe(-Infinity);
    expect(stopped.rushDecibels).toBe(-Infinity);
  });
});

const PROPELLER = {
  radiusMeters: 1.5,
  blades: 3,
  chordMeters: 0.2,
  rotorSpeedRadiansPerSecond: 150,
  thrustNewtons: 6000,
  shaftPowerWatts: 400_000,
};

const hearPropeller = (
  degreesOffNose: number,
  airspeedMetersPerSecond = 0,
  given = {},
) => {
  const cosine = Math.cos((degreesOffNose * Math.PI) / 180);

  return propellerNoise(
    { ...PROPELLER, ...given },
    { ...STILL_AIR, airspeedMetersPerSecond },
    { axisCosine: cosine, flightCosine: cosine },
    createBladeNoise(),
  );
};

/** The disc's forces summed over a ring of dipoles, turn by turn */
const sumOfDipoles = (degreesOffNose: number, harmonic: number): number => {
  const cosine = Math.cos((degreesOffNose * Math.PI) / 180);
  const sine = Math.sin((degreesOffNose * Math.PI) / 180);
  const { blades, rotorSpeedRadiansPerSecond: turning } = PROPELLER;
  const ring = 0.8 * PROPELLER.radiusMeters;
  const drag = PROPELLER.shaftPowerWatts / (turning * ring);
  const order = harmonic * blades;
  const wave = (order * turning) / STILL_AIR.soundMetersPerSecond;
  const steps = 4000;
  let real = 0;
  let imaginary = 0;

  for (let step = 0; step < steps; step++) {
    const angle = (2 * Math.PI * step) / steps;
    // The air is pushed back by the thrust, and round by the torque
    const force =
      -PROPELLER.thrustNewtons * cosine - drag * Math.sin(angle) * sine;
    const phase = order * angle - wave * ring * sine * Math.cos(angle);

    real += (force * Math.cos(phase)) / steps;
    imaginary += (force * Math.sin(phase)) / steps;
  }

  return (
    20 *
    Math.log10(
      (wave * Math.hypot(real, imaginary)) / (2 * Math.PI * Math.SQRT2 * 2e-5),
    )
  );
};

describe("a propeller, heard", () => {
  it.each([
    [60, 1],
    [90, 1],
    [110, 1],
    [110, 2],
    [140, 1],
  ])("agrees with a sum of dipoles at %i°, harmonic %i", (angle, harmonic) => {
    expect(hearPropeller(angle).harmonicDecibels[harmonic - 1]).toBeCloseTo(
      sumOfDipoles(angle, harmonic),
      4,
    );
  });

  it("is loudest a little behind its disc, and silent on its axis", () => {
    const [ahead, behind] = [70, 110].map(
      (angle) => hearPropeller(angle).harmonicDecibels[0],
    );

    expect(behind).toBeGreaterThan(ahead);
    expect(hearPropeller(0).harmonicDecibels[0]).toBe(-Infinity);
  });

  it("gets harsher as its tips near the speed of sound", () => {
    const steepness = (rotorSpeedRadiansPerSecond: number) => {
      const { harmonicDecibels } = hearPropeller(100, 0, {
        rotorSpeedRadiansPerSecond,
      });

      return harmonicDecibels[0] - harmonicDecibels[4];
    };

    expect(steepness(200)).toBeLessThan(steepness(130) / 2);
  });

  it("stays finite past the speed of sound", () => {
    const { harmonicDecibels } = hearPropeller(80, 200, {
      rotorSpeedRadiansPerSecond: 300,
    });

    expect(harmonicDecibels.every((level) => Number.isFinite(level))).toBe(
      true,
    );
  });
});

describe("what it is worked out with", () => {
  it("has Bessel's functions right", () => {
    expect(besselFunction(0, 1)).toBeCloseTo(0.765_197_69, 7);
    expect(besselFunction(2, 1.5)).toBeCloseTo(0.232_087_68, 7);
    expect(besselFunction(10, 9)).toBeCloseTo(0.124_694_09, 7);
  });

  it("has the rush's bands hold all of its level", () => {
    let power = 0;

    // A third octave is 0.2316 of its middle wide
    for (let band = -15; band <= 21; band++) {
      const ratio = 2 ** (band / 3);

      power += rushSpectrum(ratio) * ratio;
    }

    expect(10 * Math.log10(power) - 7.5).toBeGreaterThan(-1.5);
    expect(10 * Math.log10(power) - 7.5).toBeLessThan(1.5);
  });
});
