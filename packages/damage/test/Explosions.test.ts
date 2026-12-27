import { effectClock, EFFECT_RENDER_ORDER } from "@aeronautic/core";
import type { Mesh, PointLight } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Explosions } from "../src";
import { createStage, laidPuffs } from "./helpers";

let stage: ReturnType<typeof createStage>;

beforeEach(() => {
  stage = createStage();
});

afterEach(() => stage.restore());

const middle = (values: number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

const lightOf = (explosions: Explosions) =>
  explosions.group.getObjectByName("FireLight") as PointLight;

describe("Explosions", () => {
  it("draws nothing until one goes off", () => {
    const explosions = new Explosions();

    stage.render(explosions, 0);
    expect(laidPuffs(explosions.mesh)).toHaveLength(0);

    explosions.explode();
    stage.render(explosions, 1 / 60);
    expect(laidPuffs(explosions.mesh).length).toBeGreaterThan(30);
  });

  it("lasts as long as its smoke, and says when it is gone", () => {
    const explosions = new Explosions({ smokeSeconds: 2 });
    const heard = vi.fn<() => void>();

    stage.render(explosions, 0);
    explosions.subscribe(heard);
    explosions.explode();
    expect(explosions.state.active).toBe(1);

    stage.run(explosions, 1.9);
    expect(explosions.state.active).toBe(1);

    stage.run(explosions, 0.2);
    expect(explosions.state.active).toBe(0);
    expect(laidPuffs(explosions.mesh)).toHaveLength(0);
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it("is the same explosion for the same seed", () => {
    const draw = (seed: number) => {
      const explosions = new Explosions();

      stage.render(explosions, 0);
      explosions.explode({ seed });
      stage.run(explosions, 0.5);

      return laidPuffs(explosions.mesh);
    };

    expect(draw(3)).toEqual(draw(3));
    expect(draw(3)).not.toEqual(draw(4));
  });

  it("drops the oldest past the most there may be", () => {
    const explosions = new Explosions({ quality: { explosions: 2 } });

    for (let index = 0; index < 5; index++) explosions.explode();

    expect(explosions.state.active).toBe(2);

    explosions.setQuality({ explosions: 1 });
    stage.render(explosions, 0);
    expect(explosions.state.active).toBe(1);
  });
});

describe("Explosions, as drawn", () => {
  it("draws the furthest first", () => {
    const explosions = new Explosions();

    stage.render(explosions, 0);
    explosions.explode({ position: [0, 0, 30] });
    explosions.explode({ position: [0, 0, -30] });
    stage.run(explosions, 0.4);

    const depths = laidPuffs(explosions.mesh).map(({ z }) => z);

    const closest = depths.map((depth, place) => depth - depths[place - 1]);

    // The sort tells no two apart within a millimeter
    expect(Math.min(...closest.slice(1))).toBeGreaterThan(-0.0011);
  });

  it("goes off where its group says, and drifts with the wind", () => {
    const explosions = new Explosions({
      windMetersPerSecond: [10, 0, 0],
      slowSeconds: 0.01,
    });

    explosions.group.position.set(50, 0, 0);
    stage.render(explosions, 0);
    explosions.explode({ position: [-50, 0, 0] });
    stage.run(explosions, 2);

    const across = middle(laidPuffs(explosions.mesh).map(({ x }) => x));

    expect(across).toBeGreaterThan(14);
    expect(across).toBeLessThan(26);
  });
});

describe("Explosions, with the other effects", () => {
  it("is sorted among them from where it goes off", () => {
    const explosions = new Explosions();

    stage.render(explosions, 0);
    explosions.explode({ position: [0, 0, -400] });
    stage.run(explosions, 0.5);

    const mesh = explosions.mesh as Mesh;

    expect(mesh.renderOrder).toBe(EFFECT_RENDER_ORDER);
    expect(mesh.geometry.boundingSphere!.center.z).toBeCloseTo(-400, -1);
  });

  it("holds with the clock they share", () => {
    const explosions = new Explosions({ smokeSeconds: 1 });

    stage.render(explosions, 0);
    explosions.explode();

    try {
      effectClock.timeScale = 0;
      stage.run(explosions, 5);
      expect(explosions.state.active).toBe(1);
    } finally {
      effectClock.timeScale = 1;
    }

    stage.run(explosions, 1.1);
    expect(explosions.state.active).toBe(0);
  });
});

describe("Explosions, as set", () => {
  it("lights the scene, then goes dark with its fire", () => {
    const explosions = new Explosions({ fireSeconds: 1 });

    stage.render(explosions, 0);
    expect(lightOf(explosions).intensity).toBe(0);

    explosions.explode();
    stage.run(explosions, 0.1);
    expect(lightOf(explosions).intensity).toBeGreaterThan(0);

    stage.run(explosions, 1);
    expect(lightOf(explosions).intensity).toBe(0);
  });

  it("puts a setting left out back to its default", () => {
    const explosions = new Explosions({ timeScale: 0.5, radiusMeters: 3 });

    explosions.setSettings({ radiusMeters: 4 });
    expect(explosions.settings).toEqual({ radiusMeters: 4 });
    expect(explosions.timeScale).toBe(1);
  });
});
