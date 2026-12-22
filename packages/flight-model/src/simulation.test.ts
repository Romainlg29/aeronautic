import { Flight } from "@aeronautic/core";
import { Object3D, Vector3 } from "three";
import { describe, expect, it, vi } from "vitest";
import { fighter, fighter_shape } from "./fighter-setup.fixture";
import type { FromWorker, ToWorker } from "./protocol";
import { Simulation, type PilotInput, type Placed } from "./simulation";

const DEG = Math.PI / 180;
const HIGH = [0, 3000, 0] as const;

/** Fly for a while at sixty frames a second */
const fly = (
  simulation: Simulation,
  seconds: number,
  input: Partial<PilotInput> = {},
) => {
  simulation.input(input);

  for (let frame = 0; frame < seconds * 60; frame++) simulation.update(1 / 60);
};

const start = (placed: Placed, options = {}) => {
  const simulation = new Simulation({ aircraft: fighter(options) });

  simulation.place({ position: HIGH, ...placed });

  return simulation;
};

const pose = (simulation: Simulation) => {
  const object = new Object3D();

  simulation.pose(object);

  return object;
};

const nose = (simulation: Simulation) =>
  new Vector3(0, 0, -1).applyQuaternion(pose(simulation).quaternion);

describe("measure_shape", () => {
  it("finds the fighter's fins: a pair, leaning out, on the wing", () => {
    const { fins } = fighter_shape;

    expect(fins?.count).toBe(2);
    expect(fins!.offsetM).toBeGreaterThan(1.3);
    expect(fins!.offsetM).toBeLessThan(2.2);
    expect(fins!.cantRad / DEG).toBeGreaterThan(20);
    expect(fins!.rootM + fins!.heightM).toBeCloseTo(1.4, 1);
  });

  it("finds its elevons and rudders on both sides", () => {
    const count = (kind: string, side: string) =>
      fighter_shape.controls.filter(
        (panel) => panel.kind === kind && panel.side === side,
      ).length;

    expect(count("elevon", "left")).toBe(2);
    expect(count("elevon", "right")).toBe(2);
    expect(count("rudder", "left")).toBe(1);
    expect(count("rudder", "right")).toBe(1);
  });
});

describe("Simulation", () => {
  it("holds one g and its height, let go of", () => {
    const simulation = start({ airspeedMPerS: 200 });

    fly(simulation, 15);

    expect(simulation.read("loadFactor")).toBeCloseTo(1, 1);
    expect(Math.abs(pose(simulation).position.y - 3000)).toBeLessThan(60);
    expect(simulation.read("angleOfAttack") / DEG).toBeGreaterThan(1);
    expect(simulation.read("angleOfAttack") / DEG).toBeLessThan(4);
  });

  it("goes the way the stick and the pedals say", () => {
    const pulled = start({ airspeedMPerS: 220 });
    fly(pulled, 1.5, { pitch: 1 });
    expect(nose(pulled).y).toBeGreaterThan(0.2);
    expect(pulled.read("loadFactor")).toBeGreaterThan(4);

    const rolled = start({ airspeedMPerS: 220 });
    fly(rolled, 0.5, { roll: 1 });
    // Right wing down
    expect(
      new Vector3(1, 0, 0).applyQuaternion(pose(rolled).quaternion).y,
    ).toBeLessThan(-0.3);

    const yawed = start({ airspeedMPerS: 220 });
    fly(yawed, 3, { yaw: 1 });
    // Nose right of where it goes: the wind from the left
    expect(nose(yawed).x).toBeGreaterThan(0.1);
    expect(yawed.read("sideslip") / DEG).toBeCloseTo(-10, 0);
  });

  it("keeps to its limits", () => {
    const simulation = start({ airspeedMPerS: 260, throttle: 1.1 });
    let most = 0;
    let steepest = 0;

    simulation.input({ pitch: 1 });

    for (let frame = 0; frame < 360; frame++) {
      simulation.update(1 / 60);
      most = Math.max(most, simulation.read("loadFactor"));
      steepest = Math.max(steepest, simulation.read("angleOfAttack") / DEG);
    }

    expect(most).toBeLessThan(9.5);
    expect(steepest).toBeLessThan(31);
  });

  it("pulls its nose up slow by its nozzles, and hardly without them", () => {
    const pull = (vectoring: boolean) => {
      const aircraft = fighter();

      if (!vectoring)
        for (const engine of aircraft.engines) {
          engine.vectorPitchRad = 0;
          engine.vectorYawRad = 0;
        }

      const simulation = new Simulation({ aircraft });

      simulation.place({ position: HIGH, airspeedMPerS: 40, throttle: 1.1 });
      fly(simulation, 0.8, { pitch: 1 });

      return simulation;
    };

    const with_them = pull(true);
    const without = pull(false);

    expect(nose(with_them).y).toBeGreaterThan(2 * nose(without).y);
    expect(with_them.moments().nozzles[0]).toBeGreaterThan(
      with_them.moments().all[0] * 0.5,
    );
  });

  it("goes through Mach one level at height, in reheat", () => {
    const simulation = start({
      position: [0, 11_000, 0],
      airspeedMPerS: 285,
      throttle: 1.1,
    });

    fly(simulation, 90);

    expect(simulation.read("mach")).toBeGreaterThan(1.2);
    expect(simulation.read("mach")).toBeLessThan(1.8);
    expect(simulation.read("loadFactor")).toBeCloseTo(1, 1);
  });

  it("stays finite tumbling backwards, stopped and inverted", () => {
    for (const placed of [
      { airspeedMPerS: 0 },
      { airspeedMPerS: -80 },
      { airspeedMPerS: 150, bankDeg: 180 },
      { airspeedMPerS: 90, pitchDeg: 90 },
    ]) {
      for (const control of ["fly-by-wire", "direct"] as const) {
        const simulation = start(placed, { control });

        fly(simulation, 10, { pitch: 1, roll: 0.5, yaw: -1 });

        expect(pose(simulation).position.toArray().every(Number.isFinite)).toBe(
          true,
        );
        expect(simulation.read("airspeed")).toBeLessThan(700);
      }
    }
  });

  it("flies the same at any frame rate", () => {
    const at = (hz: number) => {
      const simulation = start({ airspeedMPerS: 220 });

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
    const simulation = new Simulation({ aircraft });

    simulation.place({ position: HIGH, airspeedMPerS: 200 });

    const forward = new Vector3(1, 0, 0).applyQuaternion(
      pose(simulation).quaternion,
    );

    expect(forward.z).toBeCloseTo(-1, 6);
  });

  it("turns about its mass, not its model's origin", () => {
    const simulation = start(
      { airspeedMPerS: 200, pitchDeg: 30, bankDeg: 40 },
      { centreOfMass: [0, 0.5, 1] },
    );

    expect(
      pose(simulation).position.distanceTo(new Vector3(...HIGH)),
    ).toBeLessThan(1e-9);
  });

  it("writes the flight everything else reads", () => {
    const simulation = start({ airspeedMPerS: 200 });
    const flight = new Flight();

    fly(simulation, 2, { throttle: 1, roll: 0.5 });
    simulation.write(flight);

    expect(flight.values.airspeedMPerS).toBeCloseTo(
      simulation.read("airspeed"),
      9,
    );
    expect(flight.values.mach).toBeCloseTo(simulation.read("mach"), 2);
    expect(flight.values.rollRateRadPerS).toBeGreaterThan(0.5);
    expect(flight.values.roll).toBeGreaterThan(0);
    expect(flight.values.altitudeM).toBeGreaterThan(2500);
  });
});

describe("Simulation in a worker", () => {
  /** The real worker's code, its two ends joined by hand */
  const pair = async () => {
    const listeners: ((event: { data: FromWorker }) => void)[] = [];
    const answers: FromWorker[] = [];
    const transfers: number[] = [];

    vi.resetModules();
    vi.stubGlobal("postMessage", (message: FromWorker, move: ArrayBuffer[]) =>
      answers.push(structuredClone(message, { transfer: move })),
    );
    await import("./worker");

    const receive = (
      globalThis as unknown as {
        onmessage: (event: { data: ToWorker }) => void;
      }
    ).onmessage;

    const worker = {
      addEventListener: (_: string, listener: (typeof listeners)[0]) =>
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
        for (const data of answers.splice(0))
          for (const listener of listeners) listener({ data });
      },
    };
  };

  it("flies as it does on the page, a frame behind", async () => {
    const { worker, answer, transfers } = await pair();
    const away = new Simulation({ aircraft: fighter(), worker });
    const here = new Simulation({ aircraft: fighter() });

    for (const simulation of [away, here]) {
      simulation.place({ position: HIGH, airspeedMPerS: 220 });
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

  it("makes up the time a slow worker missed", async () => {
    const { worker, answer } = await pair();
    const away = new Simulation({ aircraft: fighter(), worker });

    away.place({ position: HIGH, airspeedMPerS: 220 });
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
