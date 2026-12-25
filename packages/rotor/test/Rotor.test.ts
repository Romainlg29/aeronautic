import { effectClock, Flight } from "@aeronautic/core";
import {
  type InstancedBufferGeometry,
  PerspectiveCamera,
  Scene,
  Vector3,
} from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Rotor } from "../src/Rotor";
import type { RotorOptions } from "../src/rotorOptions";

let nowMilliseconds = 0;
let frame = 0;

const hover = (options: RotorOptions = {}, heightMeters = 8) => {
  const rotor = new Rotor({ quality: "low", ...options });

  rotor.group.position.y = heightMeters;

  return rotor;
};

/**
 * Draw the rotor's dust for a while, in frames of a sixtieth of a second.
 * @param rotor What to draw
 * @param seconds How long
 */
const fly = (rotor: Rotor, seconds: number) => {
  const camera = new PerspectiveCamera(50, 1, 0.1, 10_000);

  camera.position.set(-50, 5, 0);
  camera.lookAt(0, 5, 0);
  camera.updateMatrixWorld();
  vi.spyOn(performance, "now").mockImplementation(() => nowMilliseconds);

  for (let elapsed = 0; elapsed <= seconds; elapsed += 1 / 60) {
    nowMilliseconds += 1000 / 60;
    frame++;
    rotor.group.updateMatrixWorld();

    for (const mesh of [rotor.blades, rotor.vortices, rotor.cloud]) {
      mesh.onBeforeRender(
        {
          info: { frame },
          getDrawingBufferSize: (target: {
            set: (x: number, y: number) => void;
          }) => target.set(800, 800),
        } as never,
        new Scene(),
        camera,
        null as never,
        null as never,
        null as never,
      );
    }
  }
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the dust a rotor lifts", () => {
  it("lifts dust near the ground, and none from high up", () => {
    const low = hover();
    const high = hover({}, 400);

    fly(low, 2);
    fly(high, 2);

    expect(low.state.liftedKilogramsPerSecond).toBeGreaterThan(0);
    expect(low.airbornePuffs).toBeGreaterThan(10);
    expect(high.airbornePuffs).toBe(0);
  });

  it("lifts nothing off concrete", () => {
    const rotor = hover({ surface: "hard" });

    fly(rotor, 1);

    expect(rotor.airbornePuffs).toBe(0);
  });

  it("never holds more puffs than its quality, nor any under the ground", () => {
    const rotor = hover({ quality: { puffs: 64 }, groundY: 2 });

    fly(rotor, 20);

    const geometry = rotor.cloud.geometry as InstancedBufferGeometry;
    const places = geometry.getAttribute("puffPlace");

    expect(rotor.airbornePuffs).toBeLessThanOrEqual(64);
    expect(geometry.instanceCount).toBe(rotor.airbornePuffs);

    for (let index = 0; index < rotor.airbornePuffs; index++) {
      const height = places.getY(index) + rotor.cloud.matrixWorld.elements[13];

      expect(height).toBeGreaterThanOrEqual(2);
      expect(Number.isFinite(places.getX(index))).toBe(true);
    }
  });

  it("draws the farthest puff first", () => {
    const rotor = hover();

    fly(rotor, 4);

    const places = rotor.cloud.geometry.getAttribute("puffPlace");

    // The camera looks along +x
    expect(places.getX(0)).toBeGreaterThan(
      places.getX(rotor.airbornePuffs - 1),
    );
  });
});

describe("a rotor among the other effects", () => {
  it("is sorted from the near side of its dust, before its hub", () => {
    const rotor = hover();

    fly(rotor, 4);

    const { cloud } = rotor;
    const middle = cloud.geometry
      .boundingSphere!.center.clone()
      .applyMatrix4(cloud.matrixWorld);

    // The camera is at x = -50
    expect(middle.x).toBeLessThan(0);
    expect(middle.x).toBeGreaterThan(-50);
  });

  it("holds its dust and its blades with the clock they share", () => {
    const rotor = hover();

    fly(rotor, 1);

    const { airbornePuffs, azimuthRadians } = rotor;

    try {
      effectClock.timeScale = 0;
      fly(rotor, 20);
    } finally {
      effectClock.timeScale = 1;
    }

    expect(rotor.airbornePuffs).toBe(airbornePuffs);
    expect(rotor.azimuthRadians).toBe(azimuthRadians);
  });
});

describe("dust in the air", () => {
  it("clears when the ground changes, and keeps it otherwise", () => {
    const rotor = hover();

    fly(rotor, 1);
    rotor.setSettings({ ...rotor.settings, skyIntensity: 2 });
    expect(rotor.airbornePuffs).toBeGreaterThan(0);

    rotor.setSettings({ ...rotor.settings, surface: "water" });
    expect(rotor.airbornePuffs).toBe(0);
  });
});

describe("a rotor's settings", () => {
  it("puts a setting left out back to its default", () => {
    const rotor = hover({ massKilograms: 4000 });
    const light = rotor.state.thrustNewtons;

    rotor.setSettings({});

    expect(rotor.state.thrustNewtons).toBeCloseTo(2 * light);
    expect(rotor.settings).toEqual({});
  });

  it("reads the load factor and the air from the flight", () => {
    const flight = new Flight({ loadFactor: 1.5, relativeHumidity: 0.98 });
    const rotor = hover({ flight, massKilograms: 4000, relativeHumidity: 0.1 });

    expect(rotor.state.vorticesCondense).toBe(false);
    fly(rotor, 0.1);
    expect(rotor.state.thrustNewtons).toBeCloseTo(4000 * 1.5 * 9.80665);
    expect(rotor.state.vorticesCondense).toBe(true);
  });
});

describe("a rotor flown", () => {
  it("turns its blades at the rotor's speed", () => {
    const rotor = hover({ rotorSpeedRadiansPerSecond: 1 });

    fly(rotor, 0);

    const before = rotor.azimuthRadians;

    fly(rotor, 1);
    expect(rotor.azimuthRadians - before).toBeCloseTo(61 / 60, 1);
  });

  it("strikes the ground aft of the way it flies", () => {
    const rotor = hover({
      airspeedMetersPerSecond: 12,
      frame: { forward: [1, 0, 0] },
    });

    fly(rotor, 0);

    const near = new Vector3();
    const ahead = rotor.airVelocityAt(new Vector3(14, 0.3, 0), new Vector3());

    rotor.airVelocityAt(new Vector3(-14, 0.3, 0), near);
    expect(near.length()).not.toBeCloseTo(ahead.length(), 1);
    expect(rotor._footprint.x).toBeLessThan(0);
  });

  it("adds the wind to the air it moves", () => {
    const still = hover();
    const windy = hover({ windMetersPerSecond: [0, 0, 6] });
    const place = new Vector3(20, 6, 0);

    fly(still, 0);
    fly(windy, 0);

    expect(
      windy.airVelocityAt(place, new Vector3()).z -
        still.airVelocityAt(place, new Vector3()).z,
    ).toBeCloseTo(6);
  });

  it("tells its listeners only when what it comes to changes", () => {
    const rotor = hover();
    const listener = vi.fn<() => void>();

    fly(rotor, 0);
    rotor.subscribe(listener);
    rotor.setSettings({ ...rotor.settings, skyIntensity: 3 });
    expect(listener).not.toHaveBeenCalled();

    rotor.setSettings({ ...rotor.settings, massKilograms: 5000 });
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
