import { readFileSync } from "node:fs";
import { Object3D, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { readCollisionShape } from "../src/collision/readCollisionShape";
import { FlightModel, type PilotInput } from "../src/FlightModel";
import type { Placed } from "../src/placed";
import type { BodyContact } from "../src/writtenTypes";
import { fighter } from "./fixtures/fighterSetup";

const FILE = new URL("fixtures/fighter.collision", import.meta.url);
const collision = readCollisionShape(readFileSync(FILE));

// A real fighter's stand a meter behind its mass; the model's, 2.5 m
const WHEELS = collision.wheels.map(
  ({ atMeters: [x, y, z], radiusMeters }) => ({
    at: [x, y, z > 0 ? 1.1 : z] as const,
    radiusMeters,
  }),
);

const start = (placed: Placed, stepHertz = 240) => {
  const model = new FlightModel({
    aircraft: fighter({ collision, wheels: WHEELS }),
    groundY: 0,
    stepHertz,
  });

  model.place(placed);

  return model;
};

const body = new Object3D();

const run = (
  model: FlightModel,
  seconds: number,
  input: Partial<PilotInput> = {},
) => {
  const contact = { impactMetersPerSecond: 0, part: "", loadNewtons: 0 };
  const seen = { impact: 0, parts: new Set<string>(), lowest: Infinity };

  model.input(input);

  for (let frame = 0; frame < seconds * 60; frame++) {
    model.update(1 / 60);
    model.writeBody(contact);
    model.pose(body);
    seen.impact = Math.max(seen.impact, contact.impactMetersPerSecond);
    seen.lowest = Math.min(seen.lowest, body.position.y);
    if (contact.part) seen.parts.add(contact.part);
  }

  return seen;
};

describe("readCollisionShape", () => {
  it("reads the fighter as it is", () => {
    expect(collision.wheels).toHaveLength(3);
    expect(collision.wheels[0].atMeters[2]).toBeCloseTo(-6.35, 1);
    expect((collision.tailStrikeRadians ?? 0) * 57.3).toBeCloseTo(27.2, 0);
    expect(collision.clean.name).toBe("");
    expect(collision.additions.map(({ name }) => name)).toEqual(["gear"]);
    expect(collision.clean.points.map(({ part }) => part)).toContain(
      "AIRFRAME_CenterBody_C",
    );
  });

  // crates/collision-shape/tests/file.rs has the same number
  it("reads the same bits as the Rust reader", () => {
    let hash = 0x81_1c_9d_c5;

    for (const { vertices } of collision.clean.hulls) {
      for (const bits of new Uint32Array(vertices.buffer)) {
        hash = Math.imul(hash ^ bits, 0x01_00_01_93);
      }
    }
    expect(hash >>> 0).toBe(594_442_318);
  });

  it("has hulls that are closed, with their triangles outward", () => {
    for (const { vertices, indices } of collision.clean.hulls) {
      const corner = (index: number) =>
        new Vector3().fromArray(vertices, indices[index] * 3);
      const middle = new Vector3();

      for (let at = 0; at < vertices.length; at += 3) {
        middle.add(new Vector3().fromArray(vertices, at));
      }
      middle.divideScalar(vertices.length / 3);

      // Euler's, for a closed one of triangles
      expect(indices.length / 3).toBe((vertices.length / 3 - 2) * 2);

      for (let at = 0; at < indices.length; at += 3) {
        const first = corner(at);
        const normal = corner(at + 1)
          .sub(first)
          .cross(corner(at + 2).sub(first));

        expect(normal.dot(first.sub(middle))).toBeGreaterThan(-1e-6);
      }
    }
  });

  it("refuses what is not whole", () => {
    const file = readFileSync(FILE);
    const other = Uint8Array.from(file);

    other[4] = 7;
    expect(() => readCollisionShape(new Uint8Array(20))).toThrow("not a file");
    expect(() => readCollisionShape(other)).toThrow("version 7");
    expect(() => readCollisionShape(file.subarray(0, 900))).toThrow("damaged");
    expect(() => readCollisionShape(new Uint8Array(3))).toThrow("not a file");
  });
});

describe("an aircraft's skin on the ground", () => {
  it("lands on its belly, slides and stops on it", () => {
    const jet = start({
      position: [0, 1.6, 0],
      airspeedMetersPerSecond: 70,
      throttle: 0,
    });
    const seen = run(jet, 55);
    const contact: BodyContact = {};

    jet.writeBody(contact);
    jet.pose(body);

    expect(jet.read("airspeed")).toBeLessThan(0.1);
    expect(jet.read("wheelsOnGround")).toBe(0);
    expect(contact.isOnGround).toBe(true);
    expect(contact.impactMetersPerSecond).toBeLessThan(0.05);
    expect(seen.impact).toBeGreaterThan(0.3);
    // Its lowest point is 0.92 m under its origin
    expect(body.position.y).toBeGreaterThan(0.8);
    expect(body.position.y).toBeLessThan(1.1);

    // 70 m/s against 0.2 g is 1250 m. The idling engines push on, the air back
    expect(-body.position.z).toBeGreaterThan(1000);
    expect(-body.position.z).toBeLessThan(1800);
  });

  it("lies still where it stopped, even with few steps", () => {
    for (const stepHertz of [30, 60, 240]) {
      const jet = start(
        {
          position: [0, 1, 0],
          airspeedMetersPerSecond: 1e-3,
          throttle: 0,
        },
        stepHertz,
      );

      run(jet, 8);
      jet.pose(body);

      const before = body.position.clone();
      const turned = body.quaternion.clone();

      run(jet, 5);
      jet.pose(body);
      // Its engines idle, and creep it on by some centimeters a second
      expect(body.position.distanceTo(before)).toBeLessThan(0.3);
      expect(body.quaternion.angleTo(turned)).toBeLessThan(0.01);
    }
  });

  it("never goes through, however hard it hits", () => {
    const jet = start({
      position: [0, 60, 0],
      airspeedMetersPerSecond: 150,
      pitchDegrees: -40,
      bankDegrees: 60,
    });
    const seen = run(jet, 6);

    expect(seen.impact).toBeGreaterThan(50);
    expect(seen.lowest).toBeGreaterThan(-6);
    jet.pose(body);
    expect(body.position.y).toBeGreaterThan(0.2);
    expect(body.position.length()).toBeLessThan(2000);
  });
});

describe("what of an aircraft touches", () => {
  it("touches nothing but its wheels as it stands and rolls", () => {
    const jet = start({ isOnGround: true, airspeedMetersPerSecond: 40 });

    expect(run(jet, 3, { brake: 0.5 }).parts.size).toBe(0);
    expect(jet.read("wheelsOnGround")).toBe(3);
  });

  it("strikes its tail when it is pulled up too far", () => {
    const jet = start({
      position: [0, 4.3, 0],
      airspeedMetersPerSecond: 1,
      pitchDegrees: 34,
    });

    expect([...run(jet, 0.6).parts].join(" ")).toMatch(/^NOZ_|NozzleShroud/);
  });

  it("says where it is hit, in the model's frame", () => {
    const jet = start({
      position: [0, 2.6, 0],
      airspeedMetersPerSecond: 60,
      bankDegrees: 25,
    });
    const contact = { position: new Vector3(), part: "" };

    jet.update(1 / 60);
    jet.writeBody(contact);
    expect(contact.position.x).toBeCloseTo(7, 0);
    expect(contact.part).not.toBe("");
  });
});

describe("an aircraft and its captured parts", () => {
  it("stands on the wheels it was captured with", () => {
    const { wheels } = fighter({ collision });

    expect(wheels.map(({ radiusMeters }) => radiusMeters)).toEqual(
      collision.wheels.map(({ radiusMeters }) => radiusMeters),
    );
    expect(wheels[1].at[2]).toBeCloseTo(2.55, 1);
  });

  it("goes through the ground without it, as it did", () => {
    const model = new FlightModel({ aircraft: fighter(), groundY: 0 });

    model.place({ position: [0, 5, 0], pitchDegrees: -30 });
    run(model, 1);
    model.pose(body);
    expect(body.position.y).toBeLessThan(-20);
  });

  it("hangs what it carries under it", () => {
    const bomb = {
      name: "bomb",
      hulls: [],
      points: [{ atMeters: [2, -1.6, 0] as const, part: "Bomb" }],
    };
    const model = new FlightModel({
      aircraft: fighter({
        collision: { ...collision, additions: [bomb, ...collision.additions] },
      }),
      groundY: 0,
    });

    model.place({ position: [0, 1.5, 0], airspeedMetersPerSecond: 70 });
    model.carry({ bomb: 1 });
    expect(run(model, 0.1).parts).toEqual(new Set(["Bomb"]));
    model.place({ position: [0, 1.5, 0], airspeedMetersPerSecond: 70 });
    model.carry({});
    expect(run(model, 0.02).parts.size).toBe(0);
    expect(() => model.carry({ gear: 1 })).toThrow('Name one of ["bomb"]');
  });
});
