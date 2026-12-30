import type { Vec3 } from "../types";
import { FileReader } from "./FileReader";

// The layout `collision-capture` writes, as crates/collision-shape reads it
// See docs/design/collision-capture.md

/** "ACOL", as a little-endian word */
const MAGIC = 0x4c_4f_43_41;
const VERSION = 1;

/** How finely a hull's corner is told, over the size of its hull */
const STEPS = 65_535;

/**
 * A wheel, or the wheels of a bogie together, as the aircraft stands on it.
 */
export type CollisionWheel = {
  /** The middle of its axles: right, up and aft of the model's origin */
  atMeters: Vec3;
  radiusMeters: number;

  /** Across all of its tires */
  widthMeters: number;
  tires: number;
};

/**
 * A place on an aircraft's skin that flat ground can touch.
 */
export type CollisionPoint = {
  /** Right, up and aft of the model's origin */
  atMeters: Vec3;

  /** The model's name for what is there */
  part: string;
};

/**
 * A convex piece of an aircraft, as a physics engine takes it.
 */
export type CollisionHull = {
  /** Its corners, three numbers each: right, up and aft of the origin */
  vertices: Float32Array;

  /** Three corners a triangle, counterclockwise from outside */
  indices: Uint32Array;
};

/**
 * What of an aircraft touches in one state of it.
 */
export type CollisionState = {
  /** Empty for the clean aircraft */
  name: string;
  points: readonly CollisionPoint[];
  hulls: readonly CollisionHull[];
};

/**
 * What of an aircraft touches the ground and what it runs into, worked out from
 * its model ahead of time by the `collision-capture` command. `buildAircraft`
 * and `createHelicopter` take it as `collision`.
 */
export type CollisionShape = {
  /**
   * How far its nose comes up on its main wheels until its tail strikes, or
   * null without wheels
   */
  tailStrikeRadians: number | null;

  /** How far it banks on one main wheel until something else strikes */
  wingStrikeRadians: number | null;
  wheels: readonly CollisionWheel[];

  /** The aircraft with nothing on and its gear up */
  clean: CollisionState;

  /**
   * What it may have on or open, on top of that. `gear` is its landing gear,
   * down: it touches the ground by its wheels, so it has hulls only
   */
  additions: readonly CollisionState[];
};

const readHull = (file: FileReader): CollisionHull => {
  const least = file.place();
  const size = file.place();
  const steps = size.map((length) => Math.fround(length / STEPS));
  const vertices = new Float32Array(file.count() * 3);

  for (let index = 0; index < vertices.length; index++) {
    const axis = index % 3;

    // Rounded at each step as the Rust reader's, for the same bits
    vertices[index] = least[axis] + Math.fround(file.count() * steps[axis]);
  }

  const indices = new Uint32Array(file.count() * 3);

  for (let index = 0; index < indices.length; index++) {
    indices[index] = file.byte();
    if (indices[index] * 3 >= vertices.length) file.refuseDamaged();
  }

  return { vertices, indices };
};

const readPoint = (
  file: FileReader,
  parts: readonly string[],
): CollisionPoint => {
  const atMeters = file.place();
  const part = parts[file.count()] ?? file.refuseDamaged();

  return { atMeters, part };
};

const readWheel = (file: FileReader): CollisionWheel => ({
  atMeters: file.place(),
  radiusMeters: file.number(),
  widthMeters: file.number(),
  tires: file.count(),
});

/**
 * Read a file of the `collision-capture` command. It takes a small part of a
 * millisecond, and one is enough for every aircraft of its kind.
 * @param file The file's bytes
 * @returns What it holds: `collision` of `buildAircraft`, and hulls for a
 *   physics engine
 * @example
 * ```ts
 * import { buildAircraft, type FlightData, readCollisionShape } from "@aeronautic/flight-model";
 *
 * export const loadJet = async (data: FlightData, url: string) => {
 *   const response = await fetch(url);
 *   const collision = readCollisionShape(await response.arrayBuffer());
 *
 *   // It stands on its wheels, and lands on its belly without them
 *   return buildAircraft(data, { massKilograms: 12_000, collision });
 * };
 * ```
 */
export const readCollisionShape = (
  file: ArrayBuffer | ArrayBufferView,
): CollisionShape => {
  const reader = new FileReader(file);

  if (reader.size < 8 || reader.word() !== MAGIC) {
    reader.refuse("this is not a file of `collision-capture`");
  }

  const version = reader.word();

  if (version !== VERSION) {
    reader.refuse(
      `a collision shape of version ${version}, and this reads ${VERSION}`,
    );
  }

  const tail = reader.number();
  const wing = reader.number();
  const parts = reader.list(() => reader.name());
  const wheels = reader.list(readWheel);
  const states = reader.list(() => ({
    name: reader.name(),
    points: reader.list(() => readPoint(reader, parts)),
    hulls: reader.list(readHull),
  }));

  const clean = states.at(0);

  if (clean === undefined || !reader.isAtEnd) return reader.refuseDamaged();

  return {
    tailStrikeRadians: tail > 0 ? tail : null,
    wingStrikeRadians: wing > 0 ? wing : null,
    wheels,
    clean,
    additions: states.slice(1),
  };
};
