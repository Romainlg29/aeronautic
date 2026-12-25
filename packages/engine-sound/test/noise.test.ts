import { Flight, type FlightInput } from "@aeronautic/core";
import { describe, expect, it } from "vitest";
import { resolveEngineSound, type EngineSoundPresetName } from "../src/engine";
import {
  absorption,
  createEngineRun,
  createFanNoise,
  createJetNoise,
  fanNoise,
  fineEddySpectrum,
  jetNoise,
  largeEddySpectrum,
  runEngine,
} from "../src/physics";
import { absorptionCutoff } from "../src/noise/absorption";

const run = (
  throttle: number,
  preset: EngineSoundPresetName = "fighter",
  flight: Partial<FlightInput> = {},
) => {
  const { values } = new Flight(flight);

  return {
    values,
    engine: runEngine(
      resolveEngineSound({}, preset),
      throttle,
      values,
      createEngineRun(),
    ),
  };
};

const jetAt = (degrees: number, ...engine: Parameters<typeof run>) => {
  const { values, engine: running } = run(...engine);

  return jetNoise(
    running,
    values,
    Math.cos((degrees * Math.PI) / 180),
    createJetNoise(),
  );
};

/** The angle a jet is loudest at, from dead ahead. */
const loudestAt = (...engine: Parameters<typeof run>) => {
  let best = 0;
  let most = -Infinity;

  for (let degrees = 0; degrees <= 180; degrees += 5) {
    const { mixingDecibels } = jetAt(degrees, ...engine);

    if (mixingDecibels > most) {
      most = mixingDecibels;
      best = degrees;
    }
  }

  return best;
};

describe("runEngine", () => {
  it("gives an airliner's engine its thrust and airflow", () => {
    const { engine } = run(1, "airliner");
    const thrust =
      engine.massFlowKilogramsPerSecond * engine.jetMetersPerSecond;

    // A CFM56-5B: 120 to 145 kN and about 430 kg/s
    expect(thrust).toBeGreaterThan(110_000);
    expect(thrust).toBeLessThan(145_000);
    expect(engine.massFlowKilogramsPerSecond).toBeCloseTo(430, -2);
  });

  it("speeds the jet up from idle to reheat", () => {
    const speeds = [0, 0.5, 1, 1.1].map(
      (throttle) => run(throttle).engine.jetMetersPerSecond,
    );

    expect(speeds).toEqual(
      speeds.toSorted((slower, faster) => slower - faster),
    );
    expect(speeds[0]).toBeLessThan(200);
    expect(speeds[3]).toBeGreaterThan(1000);
  });

  it("idles a jet at no throttle, and puts a rocket out", () => {
    expect(run(0).engine.isRunning).toBe(true);
    expect(run(-1).engine.isRunning).toBe(false);
    expect(run(0, "rocket").engine.isRunning).toBe(false);
  });
});

describe("jetNoise", () => {
  it("is loudest where a tethered F-35's is measured to be", () => {
    // 125 degrees in reheat, 135 to 145 dry (Reichman et al.)
    expect(Math.abs(loudestAt(1.1) - 125)).toBeLessThanOrEqual(15);
    expect(Math.abs(loudestAt(0.5) - 140)).toBeLessThanOrEqual(10);
    expect(loudestAt(1.1)).toBeLessThan(loudestAt(0.5));
  });

  it("crackles in reheat, and not at idle", () => {
    expect(jetAt(125, 1.1).crackleShare).toBeGreaterThan(0.9);
    expect(jetAt(125, 0).crackleShare).toBe(0);
  });

  it("deepens towards the tail", () => {
    expect(jetAt(160, 1.1).mixingHertz).toBeLessThan(
      jetAt(110, 1.1).mixingHertz / 2,
    );
  });

  it("has shock noise only when the jet is supersonic", () => {
    expect(jetAt(90, 1.1).shockDecibels).toBeGreaterThan(140);
    expect(jetAt(90, 0).shockDecibels).toBe(-Infinity);
    expect(jetAt(90, 1, "airliner").shockDecibels).toBe(-Infinity);
  });

  it("never makes more sound than a rocket's power allows", () => {
    const { engine } = run(1, "rocket");
    const watts =
      0.5 * engine.massFlowKilogramsPerSecond * engine.jetMetersPerSecond ** 2;
    let radiated = 0;

    for (let degrees = 0; degrees < 180; degrees++) {
      const angle = ((degrees + 0.5) * Math.PI) / 180;
      const { mixingDecibels } = jetAt(degrees + 0.5, 1, "rocket");

      radiated +=
        10 ** (mixingDecibels / 10 - 12) *
        2 *
        Math.PI *
        Math.sin(angle) *
        (Math.PI / 180);
    }

    expect(radiated / watts).toBeLessThan(0.01);
    expect(radiated / watts).toBeGreaterThan(0.001);
  });

  it("is quieter in flight, the air already moving with the jet", () => {
    expect(
      jetAt(90, 1, "airliner", { airspeedMetersPerSecond: 100 }).mixingDecibels,
    ).toBeLessThan(jetAt(90, 1, "airliner").mixingDecibels - 5);
  });
});

describe("fanNoise", () => {
  const fanAt = (degrees: number, ...engine: Parameters<typeof run>) =>
    fanNoise(run(...engine).engine, degrees, createFanNoise());

  it("whines as its blades pass", () => {
    // 24 blades at 5000 rpm
    expect(fanAt(40, 1, "airliner").bladeHertz).toBeCloseTo(2000);
  });

  it("buzzes ahead once its tips are supersonic, and not before", () => {
    expect(fanAt(40, 0, "airliner").buzzDecibels).toBe(-Infinity);
    expect(fanAt(40, 1, "airliner").buzzDecibels).toBeGreaterThan(
      fanAt(120, 1, "airliner").buzzDecibels + 20,
    );
  });

  it("is silent on a rocket", () => {
    expect(fanAt(40, 1, "rocket").hissDecibels).toBe(-Infinity);
  });
});

describe("absorption", () => {
  const air = {
    temperatureKelvin: 283.15,
    pressurePascals: 101_325,
    relativeHumidity: 0.7,
  };

  it.each([
    [250, 1.04],
    [1000, 3.66],
    [4000, 32.8],
    [8000, 117],
  ])("gives ISO 9613's table at %d Hz", (hertz, decibelsPerKilometer) => {
    const lost = 1000 * absorption(air, hertz);

    expect(Math.abs(lost / decibelsPerKilometer - 1)).toBeLessThan(0.02);
  });

  it("cuts the treble closer the further the sound comes", () => {
    const cutoffs = [100, 1000, 10_000].map((meters) =>
      absorptionCutoff(air, meters),
    );

    expect(cutoffs[1]).toBeLessThan(cutoffs[0] / 2);
    expect(cutoffs[2]).toBeLessThan(cutoffs[1] / 2);
  });
});

describe("the similarity spectra", () => {
  it.each([
    ["large", largeEddySpectrum, [0.5, 1, 2.5]],
    ["fine", fineEddySpectrum, [0.05, 0.15, 1, 10, 30]],
  ] as const)(
    "join up where the %s eddies' pieces meet",
    (_name, spectrum, joins) => {
      for (const join of joins) {
        const below = 10 * Math.log10(spectrum(join * (1 - 1e-9)));
        const above = 10 * Math.log10(spectrum(join));

        expect(Math.abs(above - below)).toBeLessThan(0.02);
      }

      expect(spectrum(1)).toBeCloseTo(1);
    },
  );
});
