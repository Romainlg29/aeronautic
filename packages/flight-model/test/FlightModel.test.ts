import { readFileSync } from "node:fs";
import { Flight } from "@aeronautic/core";
import { Object3D, Vector3 } from "three";
import { describe, expect, it, vi } from "vitest";
import { fighter, fighterShape } from "./fixtures/fighterSetup";
import { buildAircraft } from "../src/aircraft";
import { readFlightData } from "../src/capture/readFlightData";
import type { FromWorker, ToWorker } from "../src/protocol";
import { FlightModel, type PilotInput } from "../src/FlightModel";
import type { Placed } from "../src/placed";

const RADIANS_PER_DEGREE = Math.PI / 180;
const HIGH = [0, 3000, 0] as const;

/** Fly for a while at sixty frames a second */
const fly = (
  simulation: FlightModel,
  seconds: number,
  input: Partial<PilotInput> = {},
) => {
  simulation.input(input);

  for (let frame = 0; frame < seconds * 60; frame++) simulation.update(1 / 60);
};

const start = (placed: Placed, options = {}) => {
  const simulation = new FlightModel({ aircraft: fighter(options) });

  simulation.place({ position: HIGH, ...placed });

  return simulation;
};

const pose = (simulation: FlightModel) => {
  const object = new Object3D();

  simulation.pose(object);

  return object;
};

const nose = (simulation: FlightModel) =>
  new Vector3(0, 0, -1).applyQuaternion(pose(simulation).quaternion);

describe("measureShape", () => {
  it("finds the fighter's fins: a pair, leaning out, on the wing", () => {
    const { fins } = fighterShape;

    expect(fins?.count).toBe(2);
    expect(fins!.offsetMeters).toBeGreaterThan(1.3);
    expect(fins!.offsetMeters).toBeLessThan(2.2);
    expect(fins!.cantRadians / RADIANS_PER_DEGREE).toBeGreaterThan(20);
    expect(fins!.rootMeters + fins!.heightMeters).toBeCloseTo(1.4, 1);
  });

  it("finds its elevons and rudders on both sides", () => {
    const count = (kind: string, side: string) =>
      fighterShape.controls.filter(
        (panel) => panel.kind === kind && panel.side === side,
      ).length;

    expect(count("elevon", "left")).toBe(2);
    expect(count("elevon", "right")).toBe(2);
    expect(count("rudder", "left")).toBe(1);
    expect(count("rudder", "right")).toBe(1);
  });
});

describe("FlightModel at the controls", () => {
  it("holds one g and its height, let go of", () => {
    const simulation = start({ airspeedMetersPerSecond: 200 });

    fly(simulation, 15);

    expect(simulation.read("loadFactor")).toBeCloseTo(1, 1);
    expect(Math.abs(pose(simulation).position.y - 3000)).toBeLessThan(60);
    expect(
      simulation.read("angleOfAttack") / RADIANS_PER_DEGREE,
    ).toBeGreaterThan(1);
    expect(simulation.read("angleOfAttack") / RADIANS_PER_DEGREE).toBeLessThan(
      4,
    );
  });

  it("goes the way the stick and the pedals say", () => {
    const pulled = start({ airspeedMetersPerSecond: 220 });
    fly(pulled, 1.5, { pitch: 1 });
    expect(nose(pulled).y).toBeGreaterThan(0.2);
    expect(pulled.read("loadFactor")).toBeGreaterThan(4);

    const rolled = start({ airspeedMetersPerSecond: 220 });
    fly(rolled, 0.5, { roll: 1 });
    // Right wing down
    expect(
      new Vector3(1, 0, 0).applyQuaternion(pose(rolled).quaternion).y,
    ).toBeLessThan(-0.3);

    const yawed = start({ airspeedMetersPerSecond: 220 });
    fly(yawed, 3, { yaw: 1 });
    // Nose right of where it goes: the wind from the left
    expect(nose(yawed).x).toBeGreaterThan(0.1);
    expect(yawed.read("sideslip") / RADIANS_PER_DEGREE).toBeCloseTo(-10, 0);
  });

  it("keeps to its limits", () => {
    const simulation = start({ airspeedMetersPerSecond: 260, throttle: 1.1 });
    let most = 0;
    let steepest = 0;

    simulation.input({ pitch: 1 });

    for (let frame = 0; frame < 360; frame++) {
      simulation.update(1 / 60);
      most = Math.max(most, simulation.read("loadFactor"));
      steepest = Math.max(
        steepest,
        simulation.read("angleOfAttack") / RADIANS_PER_DEGREE,
      );
    }

    expect(most).toBeLessThan(9.5);
    expect(steepest).toBeLessThan(31);
  });
});

describe("FlightModel at the edges of flight", () => {
  it("pulls its nose up slow by its nozzles, and hardly without them", () => {
    const pull = (vectoring: boolean) => {
      const aircraft = fighter();

      if (!vectoring) {
        for (const engine of aircraft.engines) {
          engine.vectorPitchRadians = 0;
          engine.vectorYawRadians = 0;
        }
      }

      const simulation = new FlightModel({ aircraft });

      simulation.place({
        position: HIGH,
        airspeedMetersPerSecond: 40,
        throttle: 1.1,
      });
      fly(simulation, 0.8, { pitch: 1 });

      return simulation;
    };

    const withThem = pull(true);
    const without = pull(false);

    expect(nose(withThem).y).toBeGreaterThan(2 * nose(without).y);
    expect(withThem.moments().nozzles[0]).toBeGreaterThan(
      withThem.moments().all[0] * 0.5,
    );
  });

  it("goes through Mach one level at height, in reheat", () => {
    const simulation = start({
      position: [0, 11_000, 0],
      airspeedMetersPerSecond: 285,
      throttle: 1.1,
    });

    fly(simulation, 90);

    expect(simulation.read("mach")).toBeGreaterThan(1.2);
    expect(simulation.read("mach")).toBeLessThan(1.8);
    expect(simulation.read("loadFactor")).toBeCloseTo(1, 1);
  });

  it("stays finite tumbling backwards, stopped and inverted", () => {
    for (const placed of [
      { airspeedMetersPerSecond: 0 },
      { airspeedMetersPerSecond: -80 },
      { airspeedMetersPerSecond: 150, bankDegrees: 180 },
      { airspeedMetersPerSecond: 90, pitchDegrees: 90 },
    ]) {
      for (const control of ["fly-by-wire", "direct"] as const) {
        const simulation = start(placed, { control });

        fly(simulation, 10, { pitch: 1, roll: 0.5, yaw: -1 });

        expect(Number.isFinite(pose(simulation).position.length())).toBe(true);
        expect(simulation.read("airspeed")).toBeLessThan(700);
      }
    }
  });
});

describe("FlightModel in the scene", () => {
  it("flies the same at any frame rate", () => {
    const at = (hz: number) => {
      const simulation = start({ airspeedMetersPerSecond: 220 });

      simulation.input({ pitch: 0.4, roll: 0.2 });
      for (let frame = 0; frame < 3 * hz; frame++) simulation.update(1 / hz);

      return pose(simulation).position;
    };

    // A step's rounding apart at most: a metre at this speed
    expect(at(30).distanceTo(at(144))).toBeLessThan(1);
  });

  it("flies a model that faces another way the same", () => {
    // The same shape on a model whose nose is along +x
    const aircraft = fighter({
      forward: [1, 0, 0],
      engines: [],
    });
    const simulation = new FlightModel({ aircraft });

    simulation.place({ position: HIGH, airspeedMetersPerSecond: 200 });

    const forward = new Vector3(1, 0, 0).applyQuaternion(
      pose(simulation).quaternion,
    );

    expect(forward.z).toBeCloseTo(-1, 6);
  });

  it("turns about its mass, not its model's origin", () => {
    const simulation = start(
      { airspeedMetersPerSecond: 200, pitchDegrees: 30, bankDegrees: 40 },
      { centreOfMass: [0, 0.5, 1] },
    );

    expect(
      pose(simulation).position.distanceTo(new Vector3(...HIGH)),
    ).toBeLessThan(1e-9);
  });

  it("writes the flight everything else reads", () => {
    const simulation = start({ airspeedMetersPerSecond: 200 });
    const flight = new Flight();

    fly(simulation, 2, { throttle: 1, roll: 0.5 });
    simulation.write(flight);

    expect(flight.values.airspeedMetersPerSecond).toBeCloseTo(
      simulation.read("airspeed"),
      9,
    );
    expect(flight.values.mach).toBeCloseTo(simulation.read("mach"), 2);
    expect(flight.values.rollRateRadiansPerSecond).toBeGreaterThan(0.5);
    expect(flight.values.roll).toBeGreaterThan(0);
    expect(flight.values.altitudeMeters).toBeGreaterThan(2500);
  });
});

/** The real worker's code, its two ends joined by hand */
const pair = async () => {
  const listeners: ((event: { data: FromWorker }) => void)[] = [];
  const answers: FromWorker[] = [];
  const transfers: number[] = [];

  vi.resetModules();
  vi.stubGlobal("postMessage", (message: FromWorker, move: ArrayBuffer[]) =>
    answers.push(structuredClone(message, { transfer: move })),
  );
  await import("../src/worker");

  const receive = (
    globalThis as unknown as {
      onmessage: (event: { data: ToWorker }) => void;
    }
  ).onmessage;

  const worker = {
    addEventListener: (_unused: string, listener: (typeof listeners)[0]) =>
      listeners.push(listener),
    removeEventListener: vi.fn<() => void>(),
    terminate: vi.fn<() => void>(),
    postMessage: (message: ToWorker, move: ArrayBuffer[]) => {
      transfers.push(move.length);
      receive({ data: structuredClone(message, { transfer: move }) });
    },
  };

  return {
    worker: worker as unknown as Worker,
    transfers,
    answer: () => {
      for (const data of answers.splice(0)) {
        for (const listener of listeners) listener({ data });
      }
    },
  };
};

describe("FlightModel in a worker", () => {
  it("flies as it does on the page, a frame behind", async () => {
    const { worker, answer, transfers } = await pair();
    const away = new FlightModel({ aircraft: fighter(), worker });
    const here = new FlightModel({ aircraft: fighter() });

    for (const simulation of [away, here]) {
      simulation.place({ position: HIGH, airspeedMetersPerSecond: 220 });
      simulation.input({ pitch: 0.3, throttle: 1 });
    }

    for (let frame = 0; frame < 60; frame++) {
      away.update(1 / 60);
      here.update(1 / 60);
      answer();
    }

    expect(pose(away).position.distanceTo(pose(here).position)).toBeLessThan(
      1e-6,
    );

    // Both buffers handed over, not copied
    expect(transfers.at(-1)).toBe(2);

    away.dispose();
    expect(worker.terminate).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("tells the worker what an aircraft carries", async () => {
    const { worker, answer } = await pair();
    const file = new URL("fixtures/fighter.flight", import.meta.url);
    const aircraft = buildAircraft(readFlightData(readFileSync(file)), {
      massKilograms: 20_000,
    });
    const away = new FlightModel({ aircraft, worker });
    const clean = new FlightModel({ aircraft });
    const here = new FlightModel({ aircraft });

    for (const simulation of [away, here]) simulation.carry({ "bay open": 1 });
    for (const simulation of [away, here, clean]) simulation.update(1 / 60);
    answer();

    expect(away.read("drag")).toBe(here.read("drag"));
    expect(away.read("drag")).toBeGreaterThan(clean.read("drag"));
    vi.unstubAllGlobals();
  });

  it("makes up the time a slow worker missed", async () => {
    const { worker, answer } = await pair();
    const away = new FlightModel({ aircraft: fighter(), worker });

    away.place({ position: HIGH, airspeedMetersPerSecond: 220 });
    away.update(1 / 60);

    // Two frames with no answer, then one that carries all three
    away.update(1 / 60);
    away.update(1 / 60);
    answer();
    away.update(1 / 60);
    answer();

    // Drawn between the last two steps, so up to a step short
    const gone = -pose(away).position.z / 220;

    expect(gone).toBeGreaterThan(4 / 60 - 1 / 200);
    expect(gone).toBeLessThan(4 / 60 + 1 / 200);
    vi.unstubAllGlobals();
  });
});

describe("FlightModel in a worker, on the ground", () => {
  it("tells the worker where the ground is", async () => {
    const { worker, answer } = await pair();
    const aircraft = fighter({
      wheels: [
        { at: [-1.4, -2, 1] },
        { at: [1.4, -2, 1] },
        { at: [0, -2, -6] },
      ],
    });
    const away = new FlightModel({ aircraft, worker, groundY: () => 40 });

    away.place({ isOnGround: true });
    away.input({ brake: 1 });

    for (let frame = 0; frame < 60; frame++) {
      away.update(1 / 60);
      answer();
    }

    const tire = { isOnGround: false, loadNewtons: 0 };

    away.writeWheel(tire, 0);

    expect(pose(away).position.y).toBeCloseTo(42.38, 1);
    expect(tire.isOnGround).toBe(true);
    expect(tire.loadNewtons).toBeGreaterThan(50_000);
    vi.unstubAllGlobals();
  });
});

describe("FlightModel settings", () => {
  it("replaces them all: one left out is back at its default", () => {
    const flightModel = new FlightModel({
      aircraft: fighter(),
      temperatureOffsetKelvin: 20,
    });

    flightModel.setSettings({ windMetersPerSecond: [10, 0, 0] });

    expect(flightModel.settings).toEqual({ windMetersPerSecond: [10, 0, 0] });
    expect(flightModel.air.temperatureOffsetKelvin).toBe(0);
    expect(flightModel.air.windMetersPerSecond).toEqual([10, 0, 0]);
  });
});
