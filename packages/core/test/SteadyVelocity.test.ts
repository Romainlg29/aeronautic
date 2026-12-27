import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { SteadyVelocity } from "../src/SteadyVelocity";

const SPEED = 200;

type Run = { renderHertz: number; physicsHertz: number };

/** The slowest and fastest it says over two seconds, once settled. */
const range = ({ renderHertz, physicsHertz }: Run) => {
  const steady = new SteadyVelocity(2500);
  const position = new Vector3();
  let least = Infinity;
  let most = 0;

  for (let frame = 0; frame < renderHertz * 2; frame++) {
    const steps = Math.floor((frame / renderHertz) * physicsHertz + 1e-9);

    position.x = 1e6 + (steps / physicsHertz) * SPEED;

    const { x } = steady.read(position, 1 / renderHertz);

    if (frame < renderHertz / 2) continue;

    least = Math.min(least, x);
    most = Math.max(most, x);
  }

  return { least, most };
};

describe("SteadyVelocity", () => {
  it("reads a smooth motion exactly", () => {
    const { least, most } = range({ renderHertz: 60, physicsHertz: 60 });

    expect(least).toBeCloseTo(SPEED, 3);
    expect(most).toBeCloseTo(SPEED, 3);
  });

  it.each([
    { renderHertz: 144, physicsHertz: 60 },
    { renderHertz: 60, physicsHertz: 50 },
    { renderHertz: 60, physicsHertz: 144 },
    { renderHertz: 240, physicsHertz: 50 },
    { renderHertz: 1000, physicsHertz: 60 },
  ])("holds steady at $renderHertz Hz over $physicsHertz Hz physics", (run) => {
    const { least, most } = range(run);

    expect(least).toBeGreaterThan(SPEED * 0.94);
    expect(most).toBeLessThan(SPEED * 1.06);
  });

  it("keeps its speed through a cut", () => {
    const steady = new SteadyVelocity(2500);
    const position = new Vector3();

    for (let frame = 0; frame < 30; frame++) {
      position.x += SPEED / 60;
      steady.read(position, 1 / 60);
    }

    position.x -= 10_000;

    expect(steady.read(position, 1 / 60).x).toBeCloseTo(SPEED, 3);

    position.x += SPEED / 60;

    expect(steady.read(position, 1 / 60).x).toBeCloseTo(SPEED, 3);
  });

  it("comes to rest with what it follows", () => {
    const steady = new SteadyVelocity(2500);
    const position = new Vector3();

    for (let frame = 0; frame < 30; frame++) {
      position.x += SPEED / 60;
      steady.read(position, 1 / 60);
    }

    for (let frame = 0; frame < 15; frame++) steady.read(position, 1 / 60);

    expect(steady.velocity.x).toBe(0);
  });
});
