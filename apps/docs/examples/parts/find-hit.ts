import type { BulletHit, ImpactSurface } from "@aeronautic/gunfire";
import type { Intersection, Object3D } from "three";
import { Raycaster, Vector3 } from "three";

const raycaster = new Raycaster();
const direction = new Vector3();

/** A hit on one of the range's meshes, in that mesh's own frame. */
export const hitOf = (
  { object, point, face }: Intersection,
  way: Vector3,
): BulletHit => {
  const from = object.worldToLocal(point.clone().sub(way));
  const position = object.worldToLocal(point.clone());

  return {
    surface: object.userData.surface as ImpactSurface,
    object,
    position: position.toArray(),
    normal: face?.normal.toArray(),
    direction: position.clone().sub(from).toArray(),
  };
};

/** The first thing in a round's way from one point to another, if any. */
export const findHit = (
  range: Object3D,
  from: Vector3,
  to: Vector3,
): BulletHit | undefined => {
  raycaster.far = direction.subVectors(to, from).length();
  raycaster.set(from, direction.normalize());

  const first = raycaster.intersectObject(range).at(0);

  return first ? hitOf(first, direction) : undefined;
};
