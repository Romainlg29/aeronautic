import { Flight } from "@aeronautic/core";
import { Object3D } from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Damage } from "../src";
import { createStage, laidPuffs } from "./helpers";

let stage: ReturnType<typeof createStage>;

beforeEach(() => {
  stage = createStage();
});

afterEach(() => stage.restore());

/** How far back the furthest puff is, in the world: the camera is at 100. */
const furthestBack = (damage: Damage) =>
  Math.max(...laidPuffs(damage.mesh).map(({ z }) => z + 100));

describe("Damage trails", () => {
  it("trails its smoke behind, as far as it has flown", () => {
    const damage = new Damage({
      airspeedMetersPerSecond: 20,
      points: [{ at: [0, 0, 0] }],
    });

    stage.render(damage, 0);
    stage.run(damage, 2);

    expect(furthestBack(damage)).toBeGreaterThan(35);
    expect(furthestBack(damage)).toBeLessThan(45);
  });

  it("leaves the same trail whether the aircraft or the world moves", () => {
    const still = new Damage({ airspeedMetersPerSecond: 20 });
    const moving = new Damage({ airspeedMetersPerSecond: 20 });

    for (const damage of [still, moving]) damage.addPoint({ at: [0, 0, 0] });

    const spans = [still, moving].map((damage) => {
      stage.render(damage, 0);

      for (let frame = 0; frame < 60; frame++) {
        if (damage === moving) damage.group.position.z -= 20 / 60;

        stage.render(damage, 1 / 60);
      }

      const depths = laidPuffs(damage.mesh).map(({ z }) => z);

      return Math.max(...depths) - Math.min(...depths);
    });

    expect(spans[1]).toBeCloseTo(spans[0], -1);
  });

  it("sends the smoke up at rest", () => {
    const damage = new Damage({
      airspeedMetersPerSecond: 0,
      riseMetersPerSecond: 5,
      points: [{ at: [0, 0, 0] }],
    });

    stage.render(damage, 0);
    stage.run(damage, 3);

    expect(
      Math.max(...laidPuffs(damage.mesh).map(({ y }) => y)),
    ).toBeGreaterThan(12);
  });
});

describe("Damage points", () => {
  it("lets the smoke of a point put out fade, then forgets it", () => {
    // Slow, or the smoke is behind the camera before it has faded
    const damage = new Damage({ smokeSeconds: 1, airspeedMetersPerSecond: 20 });
    const point = damage.addPoint({ at: [0, 0, 0], fire: 1 });

    stage.render(damage, 0);
    stage.run(damage, 1);
    point.remove();
    expect(damage.state).toEqual({ points: 0, trails: 1 });

    stage.run(damage, 0.5);
    expect(laidPuffs(damage.mesh).length).toBeGreaterThan(0);

    stage.run(damage, 0.7);
    expect(damage.state).toEqual({ points: 0, trails: 0 });
    expect(laidPuffs(damage.mesh)).toHaveLength(0);
  });

  it("keeps the points when the smoke is cleared", () => {
    const damage = new Damage();
    const point = damage.addPoint({ at: [0, 0, 0] });

    stage.render(damage, 0);
    stage.run(damage, 1);
    damage.clear();
    expect(damage.state).toEqual({ points: 1, trails: 1 });

    // The handle still reaches it
    point.remove();
    expect(damage.state.points).toBe(0);
  });

  it("burns only when told to, and stops when no longer", () => {
    const damage = new Damage({ smokeSeconds: 1 });
    const point = damage.addPoint({ at: [0, 0, 0], smoke: 0 });

    stage.render(damage, 0);
    stage.run(damage, 0.5);
    expect(laidPuffs(damage.mesh)).toHaveLength(0);

    point.update({ smoke: 0, fire: 1 });
    stage.run(damage, 0.1);
    expect(laidPuffs(damage.mesh)).toHaveLength(damage.quality.flames);

    point.update({ smoke: 0 });
    stage.run(damage, 0.1);
    expect(laidPuffs(damage.mesh)).toHaveLength(0);
  });
});

describe("Damage, where it is told", () => {
  it("follows a node of the model", () => {
    const damage = new Damage({ airspeedMetersPerSecond: 0 });
    const engine = new Object3D();

    engine.position.set(7, 0, 0);
    damage.group.add(engine);
    damage.addPoint({ at: engine, smoke: 0, fire: 1 });
    stage.render(damage, 0);

    for (const { x } of laidPuffs(damage.mesh)) {
      expect(Math.abs(x - 7)).toBeLessThan(2);
    }
  });

  it("reads the airspeed from the flight over its own", () => {
    const flight = new Flight({ airspeedMetersPerSecond: 0 });
    const damage = new Damage({
      airspeedMetersPerSecond: 90,
      flight,
      points: [{ at: [0, 0, 0] }],
    });

    stage.render(damage, 0);
    stage.run(damage, 1);

    expect(furthestBack(damage)).toBeLessThan(10);
  });

  it("drops smoke whose point is out before a point still smoking", () => {
    const damage = new Damage({ quality: { points: 2 } });
    const first = damage.addPoint({ at: [0, 0, 0] });

    damage.addPoint({ at: [1, 0, 0] });
    stage.render(damage, 0);
    stage.run(damage, 0.2);
    first.remove();
    damage.addPoint({ at: [2, 0, 0] });

    expect(damage.state).toEqual({ points: 2, trails: 2 });
  });
});
