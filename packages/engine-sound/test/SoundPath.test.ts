import { Quaternion, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { createSoundSource, SoundPath } from "../src/path/SoundPath";

const SOUND = 340;

/** Fly along -Z for a while, and say where the sound at a point came from. */
const fly = (speed: number, seconds: number, listener: Vector3, start = 0) => {
  const path = new SoundPath();
  const heard = createSoundSource();
  const now = {
    position: new Vector3(),
    velocity: new Vector3(0, 0, -speed),
    attitude: new Quaternion(),
    slot: 0,
  };

  for (let frame = 0; frame <= seconds * 60; frame++) {
    now.position.z = start - (speed * frame) / 60;
    path.record(frame / 60, now);
  }

  return { delay: path.hear(listener, seconds, SOUND, heard), heard, now };
};

describe("SoundPath", () => {
  it("hears an aircraft from where it was when the sound left", () => {
    const listener = new Vector3(500, 0, 0);
    const { delay, heard, now } = fly(200, 5, listener, 700);

    // As far as sound ran in that time, and behind where it is now
    expect(heard.position.distanceTo(listener)).toBeCloseTo(delay * SOUND, 1);
    expect(heard.position.z - now.position.z).toBeCloseTo(200 * delay, 1);
  });

  it("is heard at once, as if it had always flown so", () => {
    const listener = new Vector3(0, 0, -3400);
    const { delay, heard } = fly(170, 0, listener);

    // Half the speed of sound: twice as far off when it left
    expect(delay).toBeCloseTo(20);
    expect(heard.position.z).toBeCloseTo(3400);
  });

  it("hears nothing of a supersonic aircraft before its cone arrives", () => {
    const listener = new Vector3(0, -1000, 0);

    expect(fly(510, 2, listener, 2000).delay).toBe(-1);

    // Mach 1.5 trails its cone by 1000 √(1.5² - 1) metres
    const cone = 1000 * Math.sqrt(1.5 ** 2 - 1);

    expect(fly(510, (cone - 50) / 510, listener).delay).toBe(-1);
    expect(fly(510, (cone + 50) / 510, listener).delay).toBeGreaterThan(0);
  });

  it("keeps only so much, and still answers past it", () => {
    const { delay } = fly(100, 60, new Vector3(0, 0, 50_000));

    expect(delay).toBeGreaterThan(100);
  });
});
