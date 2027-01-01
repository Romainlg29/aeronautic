import { CameraShake, Flight } from "@aeronautic/core";
import { PerspectiveCamera } from "three";
import { describe, expect, it } from "vitest";
import type { AircraftOptions } from "../src/aircraftOptions";
import { FlightModel, type FlightModelSettings } from "../src/FlightModel";
import { flow } from "../src/step/flow";
import { Gusts } from "../src/step/gusts";
import { fighter } from "./fixtures/fighterSetup";

const start = (
  settings: FlightModelSettings = {},
  options: Partial<AircraftOptions> = {},
) => {
  const simulation = new FlightModel({
    aircraft: fighter(options),
    ...settings,
  });

  simulation.place({ position: [0, 3000, 0], airspeedMetersPerSecond: 220 });
  simulation.input({ throttle: 0.9 });

  return simulation;
};

const fly = (simulation: FlightModel, seconds: number, each?: () => void) => {
  for (let frame = 0; frame < seconds * 60; frame++) {
    simulation.update(1 / 60);
    each?.();
  }
};

const spread = (values: number[]) => {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;

  return Math.sqrt(
    values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length,
  );
};

/** What it feels in a minute, once it has settled */
const minuteIn = (gustMetersPerSecond: number) => {
  const simulation = start({ gustMetersPerSecond });
  const flight = new Flight();
  const gusts: number[] = [];
  const loads: number[] = [];

  fly(simulation, 3);
  fly(simulation, 60, () => {
    simulation.write(flight);
    gusts.push(flight.values.gustUpMetersPerSecond);
    loads.push(flight.values.loadFactor);
  });

  return { gusts: spread(gusts), loads: spread(loads), simulation };
};

/** A minute flown takes a busy CI machine some 3 s, and one test flies two */
const MINUTES_FLOWN = { timeout: 30_000 };

describe("a minute of rough air", MINUTES_FLOWN, () => {
  it("leaves the aircraft alone when there is none", () => {
    const still = minuteIn(0);

    expect(still.gusts).toBe(0);
    expect(still.loads).toBeLessThan(0.01);
  });

  it("moves the aircraft, the rougher the more", () => {
    const light = minuteIn(0.8);
    const severe = minuteIn(2.3);

    expect(light.gusts / 0.8).toBeGreaterThan(0.75);
    expect(light.gusts / 0.8).toBeLessThan(1.25);
    expect(light.loads).toBeGreaterThan(0.03);
    expect(severe.loads).toBeGreaterThan(light.loads * 2);
    expect(severe.loads).toBeLessThan(0.5);

    // The control system still holds its path
    expect(severe.simulation.read("loadFactor")).toBeGreaterThan(-0.5);
    expect(Math.abs(severe.simulation.read("sideslip"))).toBeLessThan(0.1);
  });
});

describe("rough air", () => {
  it("is the same air every time", () => {
    const [once, again] = [start(), start()].map((simulation) => {
      simulation.setSettings({ gustMetersPerSecond: 1.5 });
      fly(simulation, 5);

      return simulation.read("loadFactor");
    });

    expect(once).toBe(again);
  });

  it("blows harder along the ground than up from it", () => {
    const blowing = (height: number) => {
      const gusts = new Gusts(1);
      const across: number[] = [];
      const up: number[] = [];

      flow.airspeedMetersPerSecond = 100;

      for (let step = 0; step < 200_000; step++) {
        gusts.step(1, height, 1 / 60);
        across.push(gusts.velocity[0]);
        up.push(gusts.velocity[1]);
      }

      return spread(across) / spread(up);
    };

    expect(blowing(10)).toBeGreaterThan(1.7);
    // An hour is only some 600 gusts: within a tenth or so
    expect(Math.abs(blowing(2000) - 1)).toBeLessThan(0.15);
  });

  it("shakes the pilot's camera with the same gusts", () => {
    const shakenIn = (gustMetersPerSecond: number) => {
      const simulation = start({ gustMetersPerSecond });
      const flight = new Flight();
      const shake = new CameraShake({ flight, gustMetersPerSecond: 0 });
      const camera = new PerspectiveCamera();
      let most = 0;

      fly(simulation, 5, () => {
        simulation.write(flight);
        shake.restore();
        shake.update(1 / 60);
        shake.apply(camera);
        most = Math.max(most, camera.position.length());
      });

      return most;
    };

    expect(shakenIn(0)).toBe(0);
    expect(shakenIn(1.5)).toBeGreaterThan(0);
  });
});

describe("fuel", () => {
  it("weighs less as it burns, by what the engines used", () => {
    const simulation = start({}, { fuelKilograms: 8000 });
    let burned = 0;

    simulation.input({ throttle: 1.1 });
    fly(simulation, 60, () => {
      burned += simulation.read("fuelFlow") / 60;
    });

    expect(burned).toBeGreaterThan(300);
    expect(8000 - simulation.read("fuel")).toBeCloseTo(burned, -1);
    expect(simulation.read("mass")).toBeCloseTo(
      12_000 + simulation.read("fuel"),
      6,
    );
  });

  it("climbs away from a heavier one", () => {
    const [full, empty] = [undefined, 500].map((fuelKilograms) => {
      const simulation = start({}, { fuelKilograms: 8000 });

      simulation.place({ airspeedMetersPerSecond: 200, fuelKilograms });
      simulation.input({ throttle: 1.1 });
      fly(simulation, 5);

      return simulation.read("airspeed");
    });

    expect(empty).toBeGreaterThan(full + 10);
  });

  it("stops the engines when it is gone, unless none was given", () => {
    const dry = start({}, { fuelKilograms: 20 });
    const endless = start();

    for (const simulation of [dry, endless]) {
      simulation.input({ throttle: 1.1 });
      fly(simulation, 20);
    }

    expect(dry.read("fuel")).toBe(0);
    expect(dry.read("thrust")).toBe(0);
    expect(endless.read("fuel")).toBe(Infinity);
    expect(endless.read("mass")).toBe(20_000);
    expect(endless.read("thrust")).toBeGreaterThan(50_000);
  });
});
