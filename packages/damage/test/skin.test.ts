import { readFileSync } from "node:fs";
import { readCapture } from "@aeronautic/core";
import { Group, Vector3 } from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Damage, type DamagePoint, Explosions } from "../src";
import { Skin } from "../src/skin/Skin";
import { createStage, laidPuffs } from "./helpers";

const capture = readCapture(
  readFileSync(
    new URL("../../wing-vapor/test/fixtures/fighter.shape", import.meta.url),
  ),
);

/** Under the left wing, 3 m out, in the model's frame. */
const UNDER_WING = [-3, -0.3, 0] as const;

let stage: ReturnType<typeof createStage>;

beforeEach(() => {
  stage = createStage();
});

afterEach(() => stage.restore());

/** The flames of one hit, the nose 20 degrees up from the air, from it. */
const flamesOf = (point: DamagePoint, isShaped = true) => {
  const damage = new Damage({
    capture: isShaped ? capture : null,
    angleOfAttackRadians: 0.35,
    points: [{ smoke: 0, fire: 1, radiusMeters: 0.05, ...point }],
  });

  stage.render(damage, 0);
  stage.run(damage, 0.1);

  return laidPuffs(damage.mesh).map(({ x, y, z }) => ({ x, y, z: z + 100 }));
};

describe("Skin", () => {
  const skin = new Skin(capture);
  const clearance = (x: number, y: number, z: number) =>
    skin.nearest(new Vector3(x, y, z)).clearanceMeters;

  it("tells inside from outside", () => {
    expect(clearance(0, 0, 0)).toBeLessThan(-0.5);
    expect(clearance(0, 3, 0)).toBeGreaterThan(1.5);
    expect(clearance(0, -0.14, 3)).toBeLessThan(0);
    expect(clearance(0, 1, 3)).toBeGreaterThan(0.7);
  });

  it("measures past its ends to the nearest edge", () => {
    expect(clearance(-12, 0, 0)).toBeCloseTo(12 - 9.9, 0);
    expect(clearance(3, -0.3, 9)).toBeGreaterThan(1.9);
  });

  it("puts a place on the side it is on", () => {
    const over = skin.nearest(new Vector3(0, 0.4, -3));

    expect(over.normal.toArray()).toEqual([0, 1, 0]);

    const under = skin.nearest(new Vector3(0, -0.4, -3));

    expect(under.normal.y).toBe(-1);
    expect(under.position.z).toBeCloseTo(-3);
  });
});

describe("Damage on a captured shape", () => {
  it("keeps the fire on the side of the wing that is hit", () => {
    // The air comes from below, so straight back is through the wing
    const highest = (flames: { y: number; z: number }[]) =>
      Math.max(...flames.filter(({ z }) => z < 3).map(({ y }) => y));

    expect(highest(flamesOf({ at: UNDER_WING }, false))).toBeGreaterThan(0.3);
    expect(highest(flamesOf({ at: UNDER_WING }))).toBeLessThan(0);
  });

  it("moves a hit out to the skin, unless told not to", () => {
    const lowest = (flames: { y: number }[]) =>
      Math.min(...flames.map(({ y }) => y));
    const inside = [0, 0.1, 0] as const;

    expect(lowest(flamesOf({ at: inside }))).toBeGreaterThan(0.5);
    expect(lowest(flamesOf({ at: inside, onSkin: false }))).toBeLessThan(0.5);
  });

  it("leaves a hit far from the skin where it is", () => {
    const fin = [0, 3, 4] as const;

    expect(flamesOf({ at: fin }).length).toBeGreaterThan(0);
    expect(
      Math.min(...flamesOf({ at: fin }).map(({ y }) => y)),
    ).toBeGreaterThan(2.5);
  });

  it("joins the trail to the smoke along the skin", () => {
    const damage = new Damage({
      capture,
      points: [{ at: [0, 0.6, -4], radiusMeters: 0.05 }],
    });

    stage.render(damage, 0);
    stage.run(damage, 0.5);

    const over = laidPuffs(damage.mesh).filter(({ z }) => z + 100 < 6);

    expect(over.length).toBeGreaterThanOrEqual(5);
    for (const { y } of over) expect(y).toBeGreaterThan(0.4);
  });
});

/** The furthest puff each way, a moment after it goes off. */
const reachOf = (explosion: Parameters<Explosions["explode"]>[0]) => {
  const explosions = new Explosions({
    radiusMeters: 1,
    quality: { debris: 0, sparks: 0 },
  });

  stage.render(explosions, 0);
  explosions.explode({ seed: 3, ...explosion });
  stage.run(explosions, 0.5);

  const across = laidPuffs(explosions.mesh).map(({ x }) => x);

  return (Math.max(...across) - Math.min(...across)) / 2;
};

describe("Explosions of an aircraft", () => {
  it("is sized to the aircraft, not to the settings", () => {
    const object = new Group();
    const reach = reachOf({ aircraft: { object, capture } });

    object.scale.setScalar(2);

    const twice = reachOf({ aircraft: { object, capture } });

    expect(reach).toBeGreaterThan(5 * reachOf({}));
    expect(twice / reach).toBeCloseTo(2, 1);
  });

  it("throws its pieces off wherever the aircraft is", () => {
    const explosions = new Explosions({
      quality: { puffs: 0, debris: 20, sparks: 0 },
    });
    const object = new Group();

    // Banked onto its side: the wings are one above the other
    object.position.set(40, 0, 0);
    object.rotation.z = Math.PI / 2;
    stage.render(explosions, 0);
    explosions.explode({ aircraft: { object, capture }, seed: 3 });
    stage.run(explosions, 1 / 60);

    const pieces = laidPuffs(explosions.mesh).filter(
      ({ radius }) => radius < 5,
    );
    const heights = pieces.map(({ y }) => y);

    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(8);
    for (const { x } of pieces) expect(Math.abs(x - 40)).toBeLessThan(4);
  });
});
