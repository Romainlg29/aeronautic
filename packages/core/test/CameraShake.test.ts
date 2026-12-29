import { PerspectiveCamera } from "three";
import { describe, expect, it } from "vitest";
import { CameraShake, type CameraShakeOptions, Flight } from "../src";
import { buffetAcceleration, gustAcceleration } from "../src/shake/shaking";
import { ShakenWing } from "../src/shake/ShakenWing";
import { GustNoise, ModeNoise, NormalRandom } from "../src/shake/ShakeNoise";

const GRAVITY = 9.80665;
const pulling = (angleOfAttackRadians: number) =>
  new Flight({
    airspeedMetersPerSecond: 220,
    altitudeMeters: 1500,
    loadFactor: 5,
    angleOfAttackRadians,
  });

/**
 * Shake a camera for some frames.
 * @returns How far it was off its place in each, in metres
 */
const shaken = (shake: CameraShake, seconds: number, hertz = 60) => {
  const camera = new PerspectiveCamera();

  return Array.from({ length: Math.round(seconds * hertz) }, () => {
    shake.restore();
    shake.update(1 / hertz);
    shake.apply(camera);

    return camera.position.length();
  });
};

const largest = (values: number[]) => Math.max(...values);

const rootMeanSquare = (values: number[]) =>
  Math.sqrt(values.reduce((sum, x) => sum + x * x, 0) / values.length);

describe("its clock", () => {
  it("holds it as it is at 0", () => {
    const flight = new Flight({ airspeedMetersPerSecond: 200 });
    const shake = new CameraShake({ flight });

    shaken(shake, 1);
    shake.setSettings({ timeScale: 0 });

    const [first, ...rest] = shaken(shake, 0.5);

    expect(first).toBeGreaterThan(0);
    expect(rest.every((offset) => offset === first)).toBe(true);
  });
});

describe("what shakes the airframe", () => {
  it("is a gust's change of lift over the weight", () => {
    const flight = new Flight({ airspeedMetersPerSecond: 200 });
    const { densityKilogramsPerCubicMeter: density } = flight.values;

    expect(gustAcceleration(flight.values, 1.5, 4 / 400)).toBeCloseTo(
      (density * 200 * 4 * 1.5) / 2 / 400,
      9,
    );
    expect(gustAcceleration(new Flight().values, 1.5, 4 / 400)).toBe(0);
  });

  it("buffets past the onset, by the lift it makes", () => {
    const { settings } = new CameraShake();
    const at = (alpha: number) =>
      buffetAcceleration(pulling(alpha).values, settings, 1.6 / 400);

    expect(at(0.17)).toBe(0);
    expect(at(0.2)).toBeGreaterThan(0);
    expect(at(0.4)).toBeCloseTo(0.06 * 5 * GRAVITY, 9);
    expect(at(-0.4)).toBeCloseTo(at(0.4), 9);
  });

  it("does not buffet an aircraft that stands still", () => {
    const parked = new Flight({ angleOfAttackRadians: 0.5 });

    const { settings } = new CameraShake();

    expect(buffetAcceleration(parked.values, settings, 1.6 / 400)).toBe(0);
  });

  it("is noise of variance one, whatever the step", () => {
    for (const step of [1 / 240, 1 / 30]) {
      const random = new NormalRandom(3);
      const gust = new GustNoise();
      const mode = new ModeNoise();
      const gusts: number[] = [];
      const modes: number[] = [];

      for (let i = 0; i < 60_000; i++) {
        gust.step(random, step, 0.1);
        mode.step(random, step, 10, 0.1);
        gusts.push(gust.value);
        modes.push(mode.value);
      }

      expect(Math.abs(rootMeanSquare(gusts) - 1)).toBeLessThan(0.05);
      expect(Math.abs(rootMeanSquare(modes) - 1)).toBeLessThan(0.05);
    }
  });
});

describe("CameraShake", () => {
  it("holds still without a flight, in still air, and at no strength", () => {
    const flight = pulling(0.4);
    const calm = { flight: pulling(0), gustMetersPerSecond: 0 };

    expect(largest(shaken(new CameraShake(), 1))).toBe(0);
    expect(largest(shaken(new CameraShake(calm), 1))).toBe(0);
    expect(largest(shaken(new CameraShake({ flight, strength: 0 }), 1))).toBe(
      0,
    );
    expect(largest(shaken(new CameraShake({ flight }), 1))).toBeGreaterThan(0);
  });

  it("shakes a wide pull harder than level flight", () => {
    const level = shaken(
      new CameraShake({ flight: pulling(0.05), gustMetersPerSecond: 0.2 }),
      20,
    );
    const pull = shaken(
      new CameraShake({ flight: pulling(0.4), gustMetersPerSecond: 0.2 }),
      20,
    );

    expect(rootMeanSquare(pull)).toBeGreaterThan(2 * rootMeanSquare(level));
  });

  it("shakes the same at any frame rate, and from the same seed", () => {
    const run = (hertz: number, seed: number) =>
      shaken(new CameraShake({ flight: pulling(0.4), seed }), 2, hertz).at(-1)!;

    expect(run(30, 1)).toBeCloseTo(run(120, 1), 9);
    expect(run(60, 2)).not.toBeCloseTo(run(60, 1), 6);
  });
});

describe("a captured wing", () => {
  // 80 m² at 4 a radian up to 0.4 radians, then it stalls: the default's
  // 400 kg/m² and lift coefficient of 1.6, for 32 t
  const lift = {
    machs: [0, 2],
    anglesOfAttackRadians: [-0.4, 0, 0.4, 0.8],
    liftSquareMeters: [-128, 0, 128, 0, -128, 0, 128, 0],
  };
  const run = (settings: CameraShakeOptions, alpha = 0.05) =>
    rootMeanSquare(
      shaken(new CameraShake({ flight: pulling(alpha), ...settings }), 5),
    );

  it("shakes as the wing loading does when it is the same wing", () => {
    for (const alpha of [0.05, 0.25]) {
      expect(run({ lift, massKilograms: 32_000 }, alpha)).toBeCloseTo(
        run({}, alpha),
        12,
      );
    }
  });

  it("shakes a lighter aircraft more", () => {
    const heavy = run({ lift, massKilograms: 32_000 });

    expect(run({ lift, massKilograms: 16_000 })).toBeCloseTo(2 * heavy, 12);
  });

  it("takes less of a gust at the top of its lift", () => {
    const wing = new ShakenWing(lift);

    expect(wing.slopeAt(0.1, 0.5)).toBeCloseTo(320, 9);
    expect(wing.slopeAt(0.4, 0.5)).toBeCloseTo(0, 9);
    expect(wing.highestAt(5)).toBe(128);
  });

  it("goes back to the wing loading without it", () => {
    const flight = pulling(0.05);
    const shake = new CameraShake({ flight, lift, massKilograms: 1000 });

    shake.setSettings({});

    expect(rootMeanSquare(shaken(shake, 5))).toBe(run({}));
  });
});

describe("a jolt", () => {
  it("swings back from a jolt as its spring does, and dies out", () => {
    const shake = new CameraShake({ mountDampingRatio: 0 });

    shake.jolt([0, 1, 0]);

    // v / ω, for a spring with nothing to damp it
    expect(largest(shaken(shake, 1, 240))).toBeCloseTo(
      1 / (2 * Math.PI * 4.9),
      3,
    );

    const damped = new CameraShake();

    damped.jolt([0, 1, 0]);

    const swing = shaken(damped, 2);

    expect(largest(swing)).toBeGreaterThan(0.01);
    expect(swing.at(-1)).toBeLessThan(1e-5);
  });

  it("softens a jolt that takes its time, however many there are", () => {
    const swing = (durationSeconds: number, times = 1) => {
      const shake = new CameraShake();

      for (let i = 0; i < times; i++) {
        shake.jolt([0, 1 / times, 0], durationSeconds);
      }

      return largest(shaken(shake, 1, 240));
    };

    expect(swing(0.3)).toBeLessThan(swing(0) / 2);
    expect(swing(0.001, 20)).toBeCloseTo(swing(0), 3);
  });
});

describe("the shaken camera", () => {
  it("puts the camera back, and leaves one that was moved", () => {
    const camera = new PerspectiveCamera();
    const shake = new CameraShake();

    camera.position.set(1000, 2000, 3000);
    camera.rotation.set(0.3, 0.2, 0.1);

    const placed = camera.position.clone();
    const turned = camera.quaternion.clone();

    shake.jolt([1, 1, 1]);
    shake.update(0.05);
    shake.apply(camera);
    expect(camera.position.equals(placed)).toBe(false);
    expect(camera.quaternion.equals(turned)).toBe(false);

    shake.restore();
    expect(camera.position.equals(placed)).toBe(true);
    expect(camera.quaternion.equals(turned)).toBe(true);

    shake.apply(camera);
    camera.position.set(4, 5, 6);
    shake.restore();
    expect(camera.position.toArray()).toEqual([4, 5, 6]);
    expect(camera.quaternion.equals(turned)).toBe(true);
  });

  it("goes back to a default a setting is left out of", () => {
    const shake = new CameraShake({ strength: 0, mountHertz: 9 });

    shake.setSettings({ mountHertz: 7 });

    expect(shake.settings.strength).toBe(1);
    expect(shake.settings.mountHertz).toBe(7);
  });
});
