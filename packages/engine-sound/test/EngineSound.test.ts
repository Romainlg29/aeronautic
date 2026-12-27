import { Flight } from "@aeronautic/core";
import { Group } from "three";
import { describe, expect, it, vi } from "vitest";
import { EngineSound } from "../src/EngineSound";
import type { EngineSoundOptions } from "../src/engineSoundOptions";
import { createFakeListener } from "./createFakeListener";

const FRAME = 1 / 60;

const create = (options: EngineSoundOptions = {}) => {
  const object = new Group();
  const ears = createFakeListener();
  const sound = new EngineSound({
    object,
    listener: ears.listener,
    nozzles: [{ at: [0, 0, 0] }],
    ...options,
  });

  return { object, sound, ...ears };
};

/** Run frames, moving the aircraft along -Z. */
const run = (
  { object, sound }: Pick<ReturnType<typeof create>, "object" | "sound">,
  seconds: number,
  speed = 0,
) => {
  for (let frame = 0; frame < seconds / FRAME; frame++) {
    object.position.z -= speed * FRAME;
    object.updateMatrixWorld();
    sound.update(FRAME);
  }
};

describe("EngineSound", () => {
  it("is as loud as a fighter in reheat, 50 m abeam", () => {
    const made = create({ throttle: 1.1 });

    made.place(50, 0, 0);
    run(made, 0.1);

    expect(made.sound.soundPressureDecibels).toBeGreaterThan(120);
    expect(made.sound.soundPressureDecibels).toBeLessThan(145);
  });

  it("falls 6 dB for every doubling of the distance, and more in the air", () => {
    const made = create({ throttle: 1 });

    made.place(100, 0, 0);
    run(made, 0.1);

    const near = made.sound.soundPressureDecibels;

    made.place(200, 0, 0);
    run(made, 0.1);

    expect(near - made.sound.soundPressureDecibels).toBeGreaterThan(5.5);
    expect(near - made.sound.soundPressureDecibels).toBeLessThan(9);
  });
});

describe("EngineSound, as it moves", () => {
  it("raises the pitch as it comes and drops it as it leaves", () => {
    const made = create({ nozzles: [{ at: [0, 0, 0], preset: "airliner" }] });
    const whine = () => made.context.players[5].frequency.value;

    made.object.position.z = 1000;
    made.place(0, -50, 0);
    run(made, 2, 100);

    const coming = whine();

    run(made, 18, 100);

    // (1 + M) / (1 - M), less the little it is off the path
    expect(coming / whine()).toBeCloseTo((340 + 100) / (340 - 100), 1);
  });

  it("hears the same whether the aircraft or the air is what moves", () => {
    const flown = create({ throttle: 1 });
    const blown = create({ throttle: 1, airspeedMetersPerSecond: 200 });

    // One flies past still ears. The other stands, the ears going by
    flown.place(100, 0, -200);
    run(flown, 3, 200);
    blown.sound.update(0);

    for (let frame = 0; frame < 3 / FRAME; frame++) {
      blown.place(100, 0, -200 + 200 * FRAME * (frame + 1));
      run(blown, FRAME);
    }

    expect(flown.sound.delaySeconds).toBeCloseTo(blown.sound.delaySeconds, 1);
  });
});

describe("EngineSound, moved by stepped physics", () => {
  it.each([
    ["the aircraft flying by", false],
    ["the listener flying by", true],
  ])(
    "holds its pitch with physics slower than the frames, %s",
    (_unused, isListenerMoved) => {
      const made = create({ nozzles: [{ at: [0, 0, 0], preset: "airliner" }] });
      const heard: number[] = [];

      // Far enough for the angle to hold, near enough for the sound of the
      // aircraft once it moves to have come: after 15 s
      made.place(0, -50, isListenerMoved ? 5000 : -5000);

      for (let frame = 1; frame <= 18 * 144; frame++) {
        // 250 m/s, moved sixty times a second
        const meters = (250 * Math.floor((frame / 144) * 60 + 1e-6)) / 60;

        if (isListenerMoved) made.place(0, -50, 5000 - meters);
        else made.object.position.z = -meters;

        made.object.updateMatrixWorld();
        made.sound.update(1 / 144);
        if (frame > 15.5 * 144) {
          heard.push(made.context.players[5].frequency.value);
        }
      }

      expect(Math.max(...heard) / Math.min(...heard)).toBeLessThan(1.05);
    },
  );
});

describe("EngineSound, across the air", () => {
  it("changes its throttle only once the sound has crossed the air", () => {
    const flight = new Flight({ throttle: 0 });
    const made = create({ flight });

    made.place(340, 0, 0);
    run(made, 1);

    const idle = made.sound.soundPressureDecibels;

    flight.set({ throttle: 1.1 });
    run(made, 0.9);
    expect(made.sound.soundPressureDecibels).toBeCloseTo(idle);
    run(made, 0.2);
    expect(made.sound.soundPressureDecibels).toBeGreaterThan(idle + 20);
  });

  it("is silent ahead of a supersonic aircraft", () => {
    const made = create({ airspeedMetersPerSecond: 500 });

    made.place(0, 0, -50);
    run(made, 0.5);
    expect(made.sound.delaySeconds).toBe(-1);
    expect(made.sound.soundPressureDecibels).toBe(-Infinity);

    made.place(0, 0, 50);
    run(made, 0.5);
    expect(made.sound.soundPressureDecibels).toBeGreaterThan(100);
  });
});

describe("EngineSound, as it is played", () => {
  it("puts the sound where the aircraft was, not where it is", () => {
    const made = create();

    made.object.position.z = 500;
    made.place(340, 0, 0);
    run(made, 3, 170);

    const [panner] = made.context.panners;

    expect(panner.positionZ.value).toBeGreaterThan(
      made.object.position.z + 150,
    );
  });

  it.each([
    [0, 1],
    [0.5, 0.5],
    [1, 0],
  ])(
    "at an adaptation of %d keeps %d of the difference in level",
    (adaptation, kept) => {
      // The roar comes from 4 m aft of the nozzle: put that abeam
      const made = create({
        adaptation,
        nozzles: [{ at: [0, 0, -4] }],
      });
      const level = () => {
        const { sound, context } = made;
        const [, roar] = context.outputs;

        return {
          real: sound.soundPressureDecibels,
          played: 20 * Math.log10(roar.gain.value),
        };
      };

      // Near enough for the air to take next to nothing
      made.place(20, 0, 0);
      run(made, 0.2);

      const near = level();

      made.place(40, 0, 0);
      run(made, 0.2);

      const far = level();

      expect((near.played - far.played) / (near.real - far.real)).toBeCloseTo(
        kept,
        1,
      );
    },
  );
});

describe("EngineSound, paused", () => {
  it("is silent, and goes on as it was", () => {
    const made = create({ timeScale: 1 });

    made.place(50, 0, 0);
    run(made, 0.5);

    const before = made.sound.soundPressureDecibels;

    made.sound.setSettings({ timeScale: 0 });
    run(made, 0.5);
    expect(made.sound.soundPressureDecibels).toBe(-Infinity);

    made.sound.setSettings({});
    run(made, FRAME);
    expect(made.sound.soundPressureDecibels).toBeCloseTo(before);
  });
});

describe("EngineSound, as it is set up", () => {
  it("switches an engine off, on and out", () => {
    const made = create({ nozzles: [] });
    const nozzle = made.sound.addNozzle({ at: [0, 0, 0] });

    made.place(10, 0, 0);
    run(made, 0.2);
    expect(made.sound.soundPressureDecibels).toBeGreaterThan(100);

    nozzle.on = false;
    run(made, 0.2);
    expect(made.sound.soundPressureDecibels).toBe(-Infinity);

    nozzle.remove();
    expect(made.context.players.every(({ isStopped }) => isStopped)).toBe(true);
  });

  it("says when the browser lets it play", async () => {
    const { sound } = create();
    const heard = vi.fn<() => void>();

    sound.subscribe(heard);
    expect(sound.state.isPlaying).toBe(false);
    await sound.resume();
    expect(sound.state.isPlaying).toBe(true);
    expect(heard).toHaveBeenCalledOnce();
  });

  it("goes back to the defaults for a setting left out", () => {
    const { sound } = create({ volume: 0.2 });

    sound.setSettings({ adaptation: 0 });
    expect(sound.settings).toEqual({ adaptation: 0 });
    expect(sound._look.volume).toBe(1);
  });
});
