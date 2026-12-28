import { type Object3D, Vector3 } from "three";
import type { Vec3 } from "../types";

/**
 * Where something is in the model's own frame.
 * @param at A node of the model, or a point in that frame already
 * @param object The model, if it is a node
 * @returns The point
 * @internal
 */
export const placeInModel = (
  at: Object3D | Vec3,
  object: Object3D | null,
): Vector3 => {
  if (!("isObject3D" in at)) return new Vector3(...at);

  const point = new Vector3();

  at.updateWorldMatrix(true, false);
  point.setFromMatrixPosition(at.matrixWorld);
  object?.updateWorldMatrix(true, false);

  return object?.worldToLocal(point) ?? point;
};
