import { readFileSync } from "node:fs";
import { Object3D, type Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { buildAircraft } from "../src/aircraft";
import type { AircraftOptions } from "../src/aircraftOptions";
import { type FlightData, readFlightData } from "../src/capture/readFlightData";
import { FlightModel } from "../src/FlightModel";
import type { Vec3 } from "../src/types";
import { fly, whereabouts } from "./fixtures/fly";

const file = readFileSync(new URL("fixtures/fighter.flight", import.meta.url));
const clean = readFlightData(file);

const CLEAN_KILOGRAMS = 15_000;
const INERTIA: Vec3 = [180_000, 210_000, 40_000];
const STORE_KILOGRAMS = 900;
const STORE_AT: Vec3 = [3, -0.6, 1.2];

/** The fighter with a store that weighs, and that the air does not feel */
const armed: FlightData = {
  ...clean,
  additions: [
    {
      name: "bomb",
      dragSquareMeters: new Float32Array(clean.machs.length),
      dragAtMeters: [0, 0, 0],
      sideSquareMeters: 0,
      sideAtMeters: [0, 0, 0],
      upSquareMeters: 0,
      upAtMeters: [0, 0, 0],
      massKilograms: STORE_KILOGRAMS,
      massAtMeters: STORE_AT,
    },
  ],
};

const start = (options: Partial<AircraftOptions> = {}) => {
  const simulation = new FlightModel({
    aircraft: buildAircraft(armed, {
      massKilograms: CLEAN_KILOGRAMS,
      inertiaKilogramSquareMeters: INERTIA,
      engines: [],
      control: "direct",
      ...options,
    }),
  });

  simulation.place({ position: [0, 3000, 0], airspeedMetersPerSecond: 200 });

  return simulation;
};

/** The aircraft that has the store in its own mass, centre and inertia */
const heavier = () => {
  const mass = CLEAN_KILOGRAMS + STORE_KILOGRAMS;
  const centre = STORE_AT.map((at) => (at * STORE_KILOGRAMS) / mass);
  const reduced = (CLEAN_KILOGRAMS * STORE_KILOGRAMS) / mass;
  const about = (axis: number) =>
    INERTIA[axis] +
    reduced * (STORE_AT[(axis + 1) % 3] ** 2 + STORE_AT[(axis + 2) % 3] ** 2);

  return start({
    massKilograms: mass,
    centreOfMass: [centre[0], centre[1], centre[2]],
    inertiaKilogramSquareMeters: [about(0), about(1), about(2)],
  });
};

describe("what a store weighs", () => {
  it("flies as an aircraft that is heavier there does", () => {
    const carrying = start();
    const built = heavier();

    carrying.carry({ bomb: 1 });

    for (const simulation of [carrying, built]) {
      fly(simulation, 2, { pitch: 0.2, roll: 0.3 });
    }

    const [one, two] = [carrying, built].map((each) => whereabouts(each));

    expect(one.position.distanceTo(two.position)).toBeLessThan(0.5);
    expect(one.bank).toBeCloseTo(two.bank, 0);
    expect(one.pitch).toBeCloseTo(two.pitch, 0);
    expect(carrying.read("mass")).toBeCloseTo(built.read("mass"), 6);
  });

  it("leaves with the store, and moves nothing as it does", () => {
    const simulation = start({ control: "fly-by-wire" });
    const body = new Object3D();
    const places: Vector3[] = [];

    simulation.carry({ bomb: 1 });
    fly(simulation, 1);

    for (let step = 0; step < 3; step++) {
      if (step === 1) simulation.carry({});

      simulation.update(1 / 60);
      simulation.pose(body);
      places.push(body.position.clone());
    }

    const [first, second, third] = places;

    expect(simulation.read("mass")).toBe(CLEAN_KILOGRAMS);
    expect(
      third.sub(second).distanceTo(second.clone().sub(first)),
    ).toBeLessThan(0.02);
  });

  it("rolls the aircraft to the side that it hangs on", () => {
    const rolled = (carried: number) => {
      const simulation = start();

      // The lift has to hold it up for the weight to pull a side down
      simulation.carry({ bomb: carried });
      fly(simulation, 1, { pitch: 0.2 });

      return whereabouts(simulation).bank;
    };

    expect(rolled(1)).toBeGreaterThan(rolled(0.5));
    expect(rolled(0.5)).toBeGreaterThan(0.5);
    expect(rolled(0)).toBeCloseTo(0, 1);
  });

  it("is nothing in a file that was not told it", () => {
    expect(clean.additions[0].massKilograms).toBe(0);
  });
});
