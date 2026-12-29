import { readFileSync } from "node:fs";
import { resolveAfterburnerParams } from "@aeronautic/afterburner";
import { Object3D, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { buildAircraft } from "../src/aircraft";
import type { AircraftOptions } from "../src/aircraftOptions";
import { type Carried, sumLoads } from "../src/capture/additions";
import { type FlightData, readFlightData } from "../src/capture/readFlightData";
import { FlightModel } from "../src/FlightModel";
import { forces } from "../src/forces";
import { STATE, STATE_STRIDE } from "../src/stateLayout";
import type { Flow } from "../src/step/flow";
import { carried, force, moment } from "../src/step/loads";

// The docs' fighter, as `flight-capture` wrote it: the command that did is in
// docs/design/flight-capture.md

const file = readFileSync(new URL("fixtures/fighter.flight", import.meta.url));
const data = readFlightData(file);

// And as it was written before the leading-edge flaps and what it carries
const olderFile = readFileSync(
  new URL("fixtures/fighter-version-1.flight", import.meta.url),
);
const RADIANS_PER_DEGREE = Math.PI / 180;
const settings = resolveAfterburnerParams({ nozzleRadiusMeters: 0.29 });

const fighter = (options: Partial<AircraftOptions> = {}, from = data) =>
  buildAircraft(from, {
    massKilograms: 20_000,
    engines: [-0.75, 0.75].map((out) => ({
      settings,
      at: [out, 0, 7] as const,
      vectoring: { pitchRadians: 4 * RADIANS_PER_DEGREE },
    })),
    ...options,
  });

const flowOf = (change: Partial<Flow> = {}): Flow => ({
  right: 0,
  up: 0,
  aft: 100,
  turnX: 0,
  turnY: 0,
  turnZ: 0,
  densityKilogramsPerCubicMeter: 1,
  pressurePascals: 1e5,
  temperatureKelvin: 288,
  airspeedMetersPerSecond: 100,
  mach: 0.65,
  fast: 0,
  angleOfAttackRadians: 0,
  sideslipRadians: 0,
  ...change,
});

/** What the air alone pushes it with, and turns it by */
const pushOn = (
  change: Partial<Flow>,
  controls: Partial<Record<keyof typeof STATE, number>> = {},
  options: Partial<AircraftOptions> = {},
  from = data,
) => {
  const state = new Float64Array(STATE_STRIDE);

  for (const [name, value] of Object.entries(controls)) {
    state[STATE[name as keyof typeof STATE]] = value;
  }

  forces(fighter({ engines: [], ...options }, from), flowOf(change), state, 0);

  return { force: [...force], moment: [...moment] };
};

describe("readFlightData", () => {
  it("reads the fighter's size, from anywhere in a buffer", () => {
    const shifted = new Uint8Array(file.length + 3);

    shifted.set(file, 3);

    const again: FlightData = readFlightData(shifted.subarray(3));

    expect(again).toEqual(data);
    expect(data.spanMeters).toBeCloseTo(14, 0);
    expect(data.rows).toHaveLength(
      data.machs.length * data.anglesOfAttackRadians.length * 33,
    );
  });

  it("names what may be added to it", () => {
    expect(data.additions.map(({ name }) => name)).toEqual([
      "bay open",
      "gun out",
    ]);
    expect(data.gear?.dragSquareMeters[0]).toBeCloseTo(
      data.gearDragSquareMeters,
      6,
    );
  });

  it("refuses what is not one, and says what to do", () => {
    const newer = new Uint8Array(file);

    newer[4] = 9;

    expect(() => readFlightData(new ArrayBuffer(4))).toThrow("flight-capture");
    expect(() => readFlightData(newer)).toThrow("version 9");
    expect(() => readFlightData(file.subarray(0, 900))).toThrow("damaged");
    expect(() => readFlightData(file.subarray(0, -1))).toThrow("damaged");
  });
});

/** The file as version 3, with a section after what it had */
const withSection = (tag: string, length: number, bytes: number) => {
  const before = file.length;
  const next = new Uint8Array(before + 8 + bytes);
  const view = new DataView(next.buffer);

  next.set(file);
  view.setUint32(4, 3, true);
  next.set(new TextEncoder().encode(tag), before);
  view.setUint32(before + 4, length, true);

  return next;
};

describe("a file's sections", () => {
  it("are skipped when they are not known", () => {
    expect(readFlightData(withSection("NEW!", 5, 5))).toEqual(data);
  });

  it("are refused when they run past the end", () => {
    expect(() => readFlightData(withSection("NEW!", 6, 5))).toThrow("damaged");
    expect(() =>
      readFlightData(withSection("NEW!", 0, 0).slice(0, -1)),
    ).toThrow("damaged");
  });
});

describe("a captured aircraft in the air", () => {
  // The same numbers are in crates/flight-data/tests: fighter.rs, additions.rs
  const slipping = {
    right: -8,
    angleOfAttackRadians: 0.21,
    turnX: 0.1,
    turnY: -0.2,
    turnZ: 0.6,
  };
  const hands = { pitch: 0.4, roll: -0.3, yaw: 0.7, airbrake: 1, gear: 0.5 };

  it("is pushed as crates/flight-data has it", () => {
    const { additions } = data;

    carried.loads = sumLoads([
      [additions[0], 1],
      [additions[1], 0.5],
    ]);

    const got = pushOn(slipping, { ...hands, flaps: 0.2 });

    carried.loads = null;

    expect(
      [...got.force, ...got.moment].map((value) => Math.round(value)),
    ).toEqual([-18771, 248881, 11628, -40007, -48478, 79522]);
  });

  it("still reads and flies a file of version 1", () => {
    const older = readFlightData(olderFile);
    const got = pushOn(slipping, { ...hands, flaps: 0.5 }, {}, older);

    expect(older.leadingEdgeFlapRadians).toBe(0);
    expect(
      [...got.force, ...got.moment].map((value) => Math.round(value)),
    ).toEqual([-16177, 258361, 17955, -27027, -49930, 82315]);
  });

  it("turns about the mass that it is given", () => {
    const ahead = pushOn({ angleOfAttackRadians: 0.1 });
    const behind = pushOn(
      { angleOfAttackRadians: 0.1 },
      {},
      { centreOfMass: [0, 0, 1] },
    );

    expect(behind.moment[0] - ahead.moment[0]).toBeCloseTo(ahead.force[1], 3);
  });
});

/** Where one of its own directions points in the world */
const pointing = (simulation: FlightModel, x: number, z: number) => {
  const object = new Object3D();

  simulation.pose(object);

  return new Vector3(x, 0, z).applyQuaternion(object.quaternion);
};

const start = (
  airspeedMetersPerSecond: number,
  altitudeMeters = 3000,
  from = data,
) => {
  const simulation = new FlightModel({ aircraft: fighter({}, from) });

  simulation.place({
    position: [0, altitudeMeters, 0],
    airspeedMetersPerSecond,
  });

  return simulation;
};

const fly = (simulation: FlightModel, seconds: number) => {
  let most = 0;
  let steepest = 0;

  for (let frame = 0; frame < seconds * 60; frame++) {
    simulation.update(1 / 60);
    most = Math.max(most, simulation.read("loadFactor"));
    steepest = Math.max(steepest, simulation.read("angleOfAttack"));
  }

  return { most, steepest: steepest / RADIANS_PER_DEGREE };
};

describe("a captured aircraft, flown", () => {
  it.each([
    [150, 3000],
    [200, 3000],
    [310, 3000],
    [500, 11_000],
  ])("holds one g let go of, at %i m/s and %i m", (speed, altitude) => {
    const simulation = start(speed, altitude);

    simulation.input({ throttle: 0.9 });
    fly(simulation, 10);

    expect(simulation.read("loadFactor")).toBeCloseTo(1, 1);
    expect(Math.abs(simulation.read("sideslip"))).toBeLessThan(0.01);
  });

  it("goes where the stick says, and keeps to its limits", () => {
    const pulled = start(260);

    pulled.input({ pitch: 1, throttle: 1.1 });

    const { most, steepest } = fly(pulled, 6);

    expect(most).toBeGreaterThan(5);
    expect(most).toBeLessThan(9.5);
    expect(steepest).toBeLessThan(31);

    const rolled = start(220);

    rolled.input({ roll: 1 });
    fly(rolled, 0.5);
    // Right wing down
    expect(pointing(rolled, 1, 0).y).toBeLessThan(-0.3);

    const yawed = start(220);

    yawed.input({ yaw: 1 });
    fly(yawed, 3);
    expect(pointing(yawed, 0, -1).x).toBeGreaterThan(0.05);
  });

  it("drags with what it carries, until that is gone", () => {
    const dragWith = (carrying: Carried) => {
      const simulation = start(200);

      simulation.input({ throttle: 0.5 });
      simulation.carry({ "gun out": 1 });
      simulation.carry(carrying);
      fly(simulation, 0.1);

      return simulation.read("drag");
    };
    const pressure = (0.909 * 200 ** 2) / 2;

    expect(dragWith({ "bay open": 1 }) - dragWith({})).toBeCloseTo(
      data.additions[0].dragSquareMeters[0] * pressure,
      -3,
    );
    expect(() => dragWith({ bomb: 1 })).toThrow(
      'Name one of ["bay open", "gun out"]',
    );
  });

  it("flies on after a structured clone, as into a worker", () => {
    const here = start(200);
    const there = start(200, 3000, structuredClone(data));

    for (const simulation of [here, there]) {
      simulation.input({ pitch: 0.3 });
      fly(simulation, 2);
    }

    expect(pointing(there, 0, -1)).toEqual(pointing(here, 0, -1));
  });
});
