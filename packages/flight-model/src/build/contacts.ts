import { type Quaternion, Vector3 } from "three";
import type { WheelInput } from "../aircraftOptions";
import { GEAR } from "../capture/additions";
import type {
  CollisionPoint,
  CollisionShape,
} from "../collision/readCollisionShape";
import type { BodyContacts, Vec3 } from "../types";

/**
 * Points of a skin where the stepping reads them.
 * @param points The points, from the model's origin in the body's axes
 * @param middle The centre of mass, from there too
 * @returns Them, about the mass
 */
const aboutMass = (
  points: readonly CollisionPoint[],
  middle: Vec3,
): BodyContacts => {
  const places = new Float64Array(points.length * 3);
  let reachMeters = 0;

  for (const [index, { atMeters }] of points.entries()) {
    const at = atMeters.map((place, axis) => place - middle[axis]);

    places.set(at, index * 3);
    reachMeters = Math.max(reachMeters, Math.hypot(...at));
  }

  return { places, parts: points.map(({ part }) => part), reachMeters };
};

/**
 * What of an aircraft the ground can touch, and what each thing it carries adds.
 * @param collision What was captured, if anything was
 * @param middle The centre of mass, in the body's axes from the model's origin
 * @returns Both, for the aircraft
 * @internal
 */
export const resolveContacts = (
  collision: CollisionShape | undefined,
  middle: Vec3,
): {
  contacts: BodyContacts | null;
  addedContacts: ReadonlyMap<string, BodyContacts>;
} => ({
  contacts: collision ? aboutMass(collision.clean.points, middle) : null,
  addedContacts: new Map(
    // The gear is told by the controls, and not carried
    collision?.additions
      .filter(({ name }) => name !== GEAR)
      .map(({ name, points }) => [name, aboutMass(points, middle)]),
  ),
});

/**
 * The wheels an aircraft was captured with.
 * @param collision What was captured, if anything was
 * @param frame The model's own frame from the body's axes
 * @returns Them, as they would be given
 * @internal
 */
export const capturedWheels = (
  collision: CollisionShape | undefined,
  frame: Quaternion,
): WheelInput[] =>
  collision?.wheels.map(({ atMeters, radiusMeters }) => ({
    at: new Vector3(...atMeters).applyQuaternion(frame).toArray(),
    radiusMeters,
  })) ?? [];

/**
 * All that the ground can touch, with what is carried.
 * @param all The aircraft's own, and what each thing adds
 * @returns Them together
 * @internal
 */
export const joinContacts = (all: readonly BodyContacts[]): BodyContacts => ({
  places: Float64Array.from(all.flatMap(({ places }) => [...places])),
  parts: all.flatMap(({ parts }) => parts),
  reachMeters: Math.max(0, ...all.map(({ reachMeters }) => reachMeters)),
});
