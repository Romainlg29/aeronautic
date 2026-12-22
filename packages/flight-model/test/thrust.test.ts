import { resolveAfterburnerParams } from "@aeronautic/afterburner";
import { moistAir } from "@aeronautic/core";
import { describe, expect, it } from "vitest";
import { breathesAir, noThrust, settingsThrust } from "../src/thrust";
import type { EngineSettings } from "../src/types";

/** An engine's thrust at an altitude and a Mach number */
const run = (
  settings: EngineSettings,
  throttle: number,
  altitudeMeters = 0,
  mach = 0,
) => {
  const air = moistAir(altitudeMeters, 0);
  const made = settingsThrust(
    settings,
    breathesAir(settings),
    {
      throttle,
      pressurePascals: air.pressurePascals,
      temperatureKelvin: air.temperatureKelvin,
      airspeedMetersPerSecond: mach * air.soundMetersPerSecond,
      mach,
    },
    noThrust(),
  );

  return { ...made, netNewtons: made.grossNewtons - made.ramDragNewtons };
};

const jet = resolveAfterburnerParams({ nozzleRadiusMeters: 0.29 });

describe("a jet", () => {
  it("pushes with its exhaust's momentum and pressure at the exit", () => {
    const area = Math.PI * jet.nozzleRadiusMeters ** 2;
    const pressure = jet.pressureRatio * 101_325;
    const exit =
      pressure * area * (1 + jet.gamma * jet.exitMach ** 2) - 101_325 * area;

    // Expanded all the way it gains a little on the exit's own
    expect(run(jet, 1.1).netNewtons / exit).toBeCloseTo(1, 1);
  });

  it("pushes less dry, and hardly at idle", () => {
    const full = run(jet, 1.1).netNewtons;

    expect(run(jet, 1).netNewtons / full).toBeGreaterThan(0.6);
    expect(run(jet, 1).netNewtons / full).toBeLessThan(0.8);
    expect(run(jet, 0).netNewtons / full).toBeLessThan(0.1);
  });

  it("burns more for each newton in reheat", () => {
    const wet = run(jet, 1.1);
    const dry = run(jet, 1);

    expect(wet.fuelKilogramsPerSecond / wet.netNewtons).toBeGreaterThan(
      1.3 * (dry.fuelKilogramsPerSecond / dry.netNewtons),
    );
  });

  it("loses thrust with altitude and gains it back with ram", () => {
    expect(run(jet, 1.1, 11_000).netNewtons).toBeLessThan(
      0.35 * run(jet, 1.1).netNewtons,
    );
    expect(run(jet, 1.1, 11_000, 1.6).netNewtons).toBeGreaterThan(
      1.8 * run(jet, 1.1, 11_000).netNewtons,
    );
  });

  it("follows its reheat's temperature", () => {
    const cooler = {
      ...jet,
      exitTemperatureKelvin: 1500,
      designTemperatureKelvin: jet.exitTemperatureKelvin,
    };

    expect(run(cooler, 1.1).netNewtons / run(jet, 1.1).netNewtons).toBeCloseTo(
      Math.sqrt(1500 / jet.exitTemperatureKelvin),
      6,
    );
  });
});

describe("a rocket", () => {
  const rocket = resolveAfterburnerParams(undefined, "rocket-methalox");

  it("is one by its settings", () => {
    expect(breathesAir(rocket)).toBe(false);
    expect(breathesAir(jet)).toBe(true);
  });

  it("gains the air's pressure on its exit as it climbs", () => {
    const gained =
      run(rocket, 1, 60_000).netNewtons - run(rocket, 1).netNewtons;
    const area = Math.PI * rocket.nozzleRadiusMeters ** 2;

    expect(gained / (101_325 * area)).toBeCloseTo(1, 2);
  });

  it("follows its mixture: too rich is cooler, and pushes less", () => {
    const rich = resolveAfterburnerParams(
      { propellant: { fuel: "methane", mixtureRatio: 2.4 } },
      "rocket-methalox",
    );
    const design = { designTemperatureKelvin: rocket.exitTemperatureKelvin };
    const now = run({ ...rich, ...design }, 1);
    const built = run({ ...rocket, ...design }, 1);

    expect(rich.exitTemperatureKelvin).toBeLessThan(
      rocket.exitTemperatureKelvin,
    );
    expect(now.massFlowKilogramsPerSecond).toBeCloseTo(
      built.massFlowKilogramsPerSecond,
      6,
    );
    expect(now.netNewtons).toBeLessThan(built.netNewtons);
    expect(now.exhaustMetersPerSecond).toBeLessThan(
      built.exhaustMetersPerSecond,
    );
  });

  it("is out at nothing", () => {
    expect(run(rocket, 0).netNewtons).toBe(0);
  });
});
