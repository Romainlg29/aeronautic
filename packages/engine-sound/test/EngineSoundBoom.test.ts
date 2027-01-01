import { Group } from "three";
import { describe, expect, it, vi } from "vitest";
import type {
  EngineSoundBoomOptions,
  HeardBoom,
} from "../src/boom/boomOptions";
import { EngineSound } from "../src/EngineSound";
import type { EngineSoundOptions } from "../src/engineSoundOptions";
import { createFakeListener } from "./createFakeListener";

const FRAME = 1 / 60;
const SOUND = 340;

type Pass = {
  /** How fast it flies at each moment */
  speedAt: (seconds: number) => number;
  seconds: number;
  height: number;
  from: number;

  /** Whether the listener flies along */
  isBeside?: true;
  boom?: EngineSoundBoomOptions;
  options?: EngineSoundOptions;
};

/** Fly past a listener at the origin, along -Z, and keep the booms heard. */
const pass = ({ speedAt, seconds, height, from, ...rest }: Pass) => {
  const object = new Group();
  const ears = createFakeListener();
  const booms: (HeardBoom & { at: number })[] = [];
  let at = 0;
  const sound = new EngineSound({
    object,
    listener: ears.listener,
    boom: {
      ...rest.boom,
      onBoom: (boom) => booms.push({ ...boom, at }),
    },
    ...rest.options,
  });

  object.position.set(0, height, from);
  ears.place(0, 0, rest.isBeside === true ? from + 30 : 0);

  for (; at < seconds; at += FRAME) {
    const speed = speedAt(at);

    object.position.z -= speed * FRAME;
    object.updateMatrixWorld();
    if (rest.isBeside === true) ears.place(0, 0, object.position.z + 30);

    sound.setSettings({
      airspeedMetersPerSecond: speed,
      altitudeMeters: height,
      ...rest.options,
    });
    sound.update(FRAME);
  }

  return { booms, sound, ...ears };
};

describe("EngineSound's boom", () => {
  it.each([
    ["with its airspeed", {}],
    ["with none given", { airspeedMetersPerSecond: 0 }],
  ])("comes once, as the cone does, %s", (_name, options) => {
    const { booms } = pass({
      speedAt: () => 1.5 * SOUND,
      seconds: 8,
      height: 500,
      from: 1500,
      options,
    });

    expect(booms).toHaveLength(1);

    // The cone trails the aircraft by √(M² - 1) of its height
    const trail = 500 * Math.sqrt(1.5 ** 2 - 1);

    expect(booms[0].at).toBeCloseTo((1500 + trail) / (1.5 * SOUND), 1);
    expect(booms[0].overpressurePascals).toBeGreaterThan(100);
  });

  it("comes from an aircraft first seen after it went by", () => {
    const { booms } = pass({
      speedAt: () => 2 * SOUND,
      seconds: 20,
      height: 3000,
      from: 0,
    });

    expect(booms).toHaveLength(1);
  });

  it("is not heard slower than sound, nor flying along", () => {
    const flown = { seconds: 8, height: 300, from: 1000 };
    const through = (seconds: number) => (0.8 + 0.1 * seconds) * SOUND;

    expect(pass({ ...flown, speedAt: () => 300 }).booms).toEqual([]);
    expect(pass({ ...flown, speedAt: through, isBeside: true }).booms).toEqual(
      [],
    );
  });

  it("bends away from the ground under a high aircraft near Mach one", () => {
    const high = { seconds: 60, height: 11_000, from: 0 };

    // At 295 m/s of sound: Mach 1.1, slower than sound on the ground, and 1.5
    expect(pass({ ...high, speedAt: () => 1.1 * 295 }).booms).toEqual([]);
    expect(pass({ ...high, speedAt: () => 1.5 * 295 }).booms).toHaveLength(1);
  });
});

describe("EngineSound's boom, by who hears it", () => {
  it("is louder under a heavier aircraft than over it", () => {
    const flown = { speedAt: () => 1.5 * SOUND, seconds: 8, from: 1000 };
    const boom = { massKilograms: 100_000 };
    const under = pass({ ...flown, height: 500, boom });
    const light = pass({ ...flown, height: 500 });
    const over = pass({ ...flown, height: -500, boom });

    expect(under.booms[0].overpressurePascals).toBeGreaterThan(
      1.2 * light.booms[0].overpressurePascals,
    );
    expect(over.booms[0].overpressurePascals).toBeLessThan(
      light.booms[0].overpressurePascals,
    );
  });

  it("is not heard across a camera's cut", () => {
    const object = new Group();
    const ears = createFakeListener();
    const onBoom = vi.fn<() => void>();
    const sound = new EngineSound({
      object,
      listener: ears.listener,
      boom: { onBoom },
      airspeedMetersPerSecond: 500,
    });

    for (let frame = 0; frame < 60; frame++) {
      ears.place(0, 0, (frame < 30 ? -400 : 400) + 500 * FRAME * frame);
      sound.update(FRAME);
    }

    expect(onBoom).not.toHaveBeenCalled();
  });
});

describe("EngineSound's boom, played", () => {
  const flown = {
    speedAt: () => 1.5 * SOUND,
    seconds: 8,
    height: 500,
    from: 1500,
  };

  it("waits for no click: one missed is not played later", () => {
    const { booms, context } = pass(flown);

    expect(booms).toHaveLength(1);
    expect(context.players).toEqual([]);
  });

  it("is played through the speakers once they are on", async () => {
    const object = new Group();
    const { listener, context, place } = createFakeListener();
    const sound = new EngineSound({
      object,
      listener,
      boom: {},
      airspeedMetersPerSecond: 1.5 * SOUND,
    });

    await sound.resume();
    object.position.set(0, 100, 200);
    place(0, 0, 0);

    for (let frame = 0; frame < 120; frame++) {
      object.position.z -= 1.5 * SOUND * FRAME;
      object.updateMatrixWorld();
      sound.update(FRAME);
    }

    expect(context.players).toHaveLength(1);
    expect(context.panners[0].positionY.value).toBeCloseTo(100, 0);
  });
});
