import { Flight } from "@aeronautic/core";
import { Group } from "three";
import { describe, expect, it } from "vitest";
import { EngineSound } from "../src/EngineSound";
import type { EngineSoundOptions } from "../src/engineSoundOptions";
import { createFakeListener } from "./createFakeListener";

const FRAME = 1 / 60;

/** Played in this order: the rush, the bend of all the harmonics, and them */
const BEND = 1;

const create = (options: EngineSoundOptions) => {
  const object = new Group();
  const ears = createFakeListener();
  const sound = new EngineSound({
    object,
    listener: ears.listener,
    ...options,
  });

  return {
    ...ears,
    object,
    sound,

    /** Run frames, moving the aircraft along -Z */
    run: (seconds: number, speed = 0) => {
      for (let frame = 0; frame < seconds / FRAME; frame++) {
        object.position.z -= speed * FRAME;
        object.updateMatrixWorld();
        sound.update(FRAME);
      }

      return sound.soundPressureDecibels;
    },

    /** How often a blade is heard to go by */
    passingHertz: () =>
      20 * 2 ** (ears.context.players[BEND].offset.value / 1200),
  };
};

describe("EngineSound's rotor", () => {
  it("falls 6 dB for every doubling of the distance", () => {
    const made = create({ rotors: [{ at: [0, 0, 0] }] });

    made.place(0, -50, 0);

    const near = made.run(0.2);

    // Long enough for the ears' move to be over: it bends the pitch too
    made.place(0, -100, 0);
    expect(near - made.run(1)).toBeCloseTo(6, 0);
  });

  it("beats as often as its blades go by, as heard", () => {
    const made = create({
      rotors: [{ at: [0, 0, 0], blades: 4, rotorSpeedRadiansPerSecond: 27 }],
    });

    made.place(100, 0, 0);
    made.run(0.2);
    expect(made.passingHertz()).toBeCloseTo((4 * 27) / (2 * Math.PI), 3);
  });

  it("rises in pitch as it comes and falls as it leaves", () => {
    const made = create({ rotors: [{ at: [0, 0, 0] }] });

    made.object.position.z = 1000;
    made.place(0, -50, 0);
    made.run(2, 70);

    const coming = made.passingHertz();

    made.run(25, 70);
    expect(coming / made.passingHertz()).toBeCloseTo(
      (340 + 70) / (340 - 70),
      1,
    );
  });

  it("works harder in a turn", () => {
    const flight = new Flight();
    const made = create({ flight, rotors: [{ at: [0, 0, 0] }] });

    made.place(5, -20, 0);

    const level = made.run(0.5);

    flight.set({ loadFactor: 2 });
    expect(made.run(0.5) - level).toBeGreaterThan(3);
  });

  it("is loudest to the side its thrust makes it so, however it is turned", () => {
    const made = create({ rotors: [{ at: [0, 0, 0] }] });

    made.place(0, -100, 0);

    const under = made.run(0.2);

    // Rolled onto its side, the ears are in its disc's plane instead
    made.object.rotation.z = Math.PI / 2;
    made.sound.reset();

    expect(Math.abs(made.run(0.5) - under)).toBeGreaterThan(3);
  });
});

describe("EngineSound's propeller", () => {
  it("is heard to change only once the sound has crossed the air", () => {
    const made = create({});
    const propeller = made.sound.addPropeller({ at: [0, 0, 0] });

    made.place(340, 0, 0);

    const full = made.run(1);

    propeller.thrustNewtons = 300;
    propeller.shaftPowerWatts = 15_000;
    expect(made.run(0.9)).toBeCloseTo(full);
    expect(made.run(0.2)).toBeLessThan(full - 8);
  });

  it("is silent when it stops, and when it is taken off", () => {
    const made = create({});
    const propeller = made.sound.addPropeller({
      at: [0, 0, 0],
      rotorSpeedRadiansPerSecond: ({ throttle }) => 262 * throttle,
    });

    made.place(20, 0, 0);
    expect(made.run(0.2)).toBeGreaterThan(90);
    made.sound.setSettings({ throttle: 0 });
    expect(made.run(0.2)).toBe(-Infinity);
    propeller.remove();
    expect(made.context.players).toHaveLength(26);
    expect(made.context.players.every(({ isStopped }) => isStopped)).toBe(true);
  });

  it("beats against another one like it", () => {
    const made = create({
      propellers: [{ at: [-3, 0, 0] }, { at: [3, 0, 0] }],
    });

    made.place(0, 0, 50);
    made.run(0.3);

    const [one, other] = [1, 27].map(
      (player) => made.context.players[player].offset.value,
    );

    expect(Math.abs(one - other)).toBeGreaterThan(3);
    expect(Math.abs(one - other)).toBeLessThan(15);
  });
});
