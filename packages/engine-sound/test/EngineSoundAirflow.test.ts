import { type AirflowPart, Flight } from "@aeronautic/core";
import { Group } from "three";
import { describe, expect, it } from "vitest";
import type { EngineSoundAirflowOptions } from "../src/airflow/airflowOptions";
import { EngineSound } from "../src/EngineSound";
import { createFakeListener } from "./createFakeListener";

const FRAME = 1 / 60;

const SHAPE: readonly AirflowPart[] = [
  { kind: "surface", areaSquareMeters: 28, chordMeters: 3.3, leanRadians: 0 },
  { kind: "wheels", count: 2, diameterMeters: 0.65, with: "gear" },
  { kind: "flaps", areaSquareMeters: 3, chordMeters: 0.6, throwRadians: 0.6 },
  {
    kind: "opening",
    lengthMeters: 3,
    widthMeters: 0.9,
    depthMeters: 0.8,
    with: "bay open",
  },
];

/** An aircraft flying past 100 m over the ears, with no engine */
const create = (
  airflow: EngineSoundAirflowOptions = {},
  airspeedMetersPerSecond = 100,
) => {
  const flight = new Flight({ airspeedMetersPerSecond });
  const ears = createFakeListener();
  const object = new Group();
  const sound = new EngineSound({ object, listener: ears.listener, flight });
  const wind = sound.addAirflow({ shape: SHAPE, ...airflow });
  const playing = () =>
    ears.context.players.filter(({ isStopped }) => !isStopped).length;

  ears.place(0, -100, 0);

  return {
    ...ears,
    flight,
    sound,
    wind,
    playing,
    run: (seconds: number) => {
      for (let frame = 0; frame < seconds / FRAME; frame++) sound.update(FRAME);

      return sound.soundPressureDecibels;
    },
  };
};

describe("EngineSound's wind", () => {
  it("falls 6 dB for every doubling of the distance", () => {
    const made = create();
    const near = made.run(0.3);

    made.place(0, -200, 0);
    // The air takes a little more from it too
    expect(near - made.run(2)).toBeCloseTo(6.2, 0);
  });

  it("is silent while the aircraft stands", () => {
    const made = create({ gear: 1, flaps: 1 }, 0);

    expect(made.run(0.5)).toBe(-Infinity);
    expect(made.playing()).toBe(0);
  });

  it("follows the flight's gear and flaps, once the sound has come", () => {
    const made = create();
    const clean = made.run(0.5);

    made.flight.set({ airspeedMetersPerSecond: 100, gear: 1, flaps: 1 });
    // 100 m are 0.29 s off
    expect(made.run(0.2)).toBeCloseTo(clean, 1);
    expect(made.run(0.5)).toBeGreaterThan(clean + 5);
  });

  it("opens what it is told to, by name", () => {
    const made = create();
    const shut = made.run(0.5);

    made.wind.open = { "bay open": 1, unknown: 1 };
    expect(made.run(0.5)).toBeGreaterThan(shut + 6);
    made.wind.open = {};
    expect(made.run(0.5)).toBeCloseTo(shut, 1);
  });

  it("is given how much is out in place of the flight", () => {
    const made = create({ gear: 1 });
    const down = made.run(0.5);

    made.wind.gear = ({ throttle }) => (throttle > 2 ? 1 : 0);
    expect(made.run(0.5)).toBeLessThan(down - 3);
  });
});

describe("The wind's voice", () => {
  it("plays only what is heard, and one more a frame", () => {
    const made = create();

    made.run(FRAME * 2);
    made.run(0.5);
    expect(made.playing()).toBe(1);

    made.wind.gear = 1;
    made.wind.flaps = 1;
    made.wind.open = { "bay open": 1 };
    made.run(0.5);
    // The wing, the wheels, the flaps, the bay and its howl
    expect(made.playing()).toBe(5);

    made.wind.gear = 0;
    made.wind.flaps = 0;
    made.wind.open = {};
    made.run(0.5);
    expect(made.playing()).toBe(1);

    made.place(0, -300_000, 0);
    made.sound.reset();
    made.run(0.5);
    expect(made.playing()).toBe(0);
  });

  it("stops in a pause, and once it is taken off", () => {
    const made = create();

    made.run(0.5);
    made.sound.update(0);
    expect(made.playing()).toBe(0);
    made.run(0.5);
    expect(made.playing()).toBe(1);
    made.wind.remove();
    expect(made.playing()).toBe(0);
    expect(made.run(0.1)).toBe(-Infinity);
  });
});
