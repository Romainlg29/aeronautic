import { Vector3, type Matrix4, type Object3D } from "three";
import { nameSide } from "../surfaceNames";
import type { SurfaceSide } from "../surfaceTypes";

/**
 * Which side a part is on, from its name, or else from where it sits.
 * @param name Its name
 * @param node The node
 * @param into World to the aircraft's frame
 * @returns The side
 * @internal
 */
export const sideOf = (
  name: string,
  node: Object3D,
  into: Matrix4,
): SurfaceSide => {
  const named = nameSide(name);

  if (named) return named;

  const z = new Vector3()
    .setFromMatrixPosition(node.matrixWorld)
    .applyMatrix4(into).z;

  if (Math.abs(z) < 0.05) return "centre";

  return z > 0 ? "left" : "right";
};
