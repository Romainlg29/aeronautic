import { resolve_afterburner_params } from "@aeronautic/afterburner";
import { moist_air } from "@aeronautic/core";
import { describe, expect, it } from "vitest";
import { breathes_air, no_thrust, settings_thrust } from "./thrust";
import type { EngineSettings } from "./types";

/** An engine's thrust at an altitude and a Mach number */
const run = (
  settings: EngineSettings,
  throttle: number,
  altitude_m = 0,
  mach = 0,
) => {
  const air = moist_air(altitude_m, 0);
  const made = settings_thrust(
    settings,
    breathes_air(settings),
    throttle,
    air.pressurePa,
    air.temperatureK,
    mach * air.soundMPerS,
    mach,
    no_thrust(),
  );

  return { ...made, netN: made.grossN - made.ramDragN };
};

const jet = resolve_afterburner_params({ nozzleRadiusM: 0.29 });

describe("a jet", () => {
  it("pushes with its exhaust's momentum and pressure at the exit", () => {
    const area = Math.PI * jet.nozzleRadiusM ** 2;
    const pressure = jet.pressureRatio * 101_325;
    const exit =
      pressure * area * (1 + jet.gamma * jet.exitMach ** 2) - 101_325 * area;

    // Expanded all the way it gains a little on the exit's own
    expect(run(jet, 1.1).netN / exit).toBeCloseTo(1, 1);
  });

  it("pushes less dry, and hardly at idle", () => {
    const full = run(jet, 1.1).netN;

    expect(run(jet, 1).netN / full).toBeGreaterThan(0.6);
    expect(run(jet, 1).netN / full).toBeLessThan(0.8);
    expect(run(jet, 0).netN / full).toBeLessThan(0.1);
  });

  it("burns more for each newton in reheat", () => {
    const wet = run(jet, 1.1);
    const dry = run(jet, 1);

    expect(wet.fuelKgPerS / wet.netN).toBeGreaterThan(
      1.3 * (dry.fuelKgPerS / dry.netN),
    );
  });

  it("loses thrust with altitude and gains it back with ram", () => {
    expect(run(jet, 1.1, 11_000).netN).toBeLessThan(0.35 * run(jet, 1.1).netN);
    expect(run(jet, 1.1, 11_000, 1.6).netN).toBeGreaterThan(
      1.8 * run(jet, 1.1, 11_000).netN,
    );
  });

  it("follows its reheat's temperature", () => {
    const cooler = {
      ...jet,
      exitTemperatureK: 1500,
      designTemperatureK: jet.exitTemperatureK,
    };

    expect(run(cooler, 1.1).netN / run(jet, 1.1).netN).toBeCloseTo(
      Math.sqrt(1500 / jet.exitTemperatureK),
      6,
    );
  });
});

describe("a rocket", () => {
  const rocket = resolve_afterburner_params(undefined, "rocket_methalox");

  it("is one by its settings", () => {
    expect(breathes_air(rocket)).toBe(false);
    expect(breathes_air(jet)).toBe(true);
  });

  it("gains the air's pressure on its exit as it climbs", () => {
    const gained = run(rocket, 1, 60_000).netN - run(rocket, 1).netN;
    const area = Math.PI * rocket.nozzleRadiusM ** 2;

    expect(gained / (101_325 * area)).toBeCloseTo(1, 2);
  });

  it("follows its mixture: too rich is cooler, and pushes less", () => {
    const rich = resolve_afterburner_params(
      { propellant: { fuel: "methane", mixtureRatio: 2.4 } },
      "rocket_methalox",
    );
    const design = { designTemperatureK: rocket.exitTemperatureK };
    const now = run({ ...rich, ...design }, 1);
    const built = run({ ...rocket, ...design }, 1);

    expect(rich.exitTemperatureK).toBeLessThan(rocket.exitTemperatureK);
    expect(now.massFlowKgPerS).toBeCloseTo(built.massFlowKgPerS, 6);
    expect(now.netN).toBeLessThan(built.netN);
    expect(now.exhaustMPerS).toBeLessThan(built.exhaustMPerS);
  });

  it("is out at nothing", () => {
    expect(run(rocket, 0).netN).toBe(0);
  });
});
