import { Vector3, Quaternion } from "three";
import type { ControlSurface } from "./surfaceTypes";

const AXIS_X = new Vector3(1, 0, 0);

const scratchAxis = new Vector3();

const scratchTurn = new Quaternion();

/**
 * Pose a part at a value, from its pose at zero.
 * @param surface The part
 * @param value In its own unit, positive the way it says
 * @example
 * ```tsx
 * import { type ControlSurface, poseSurface } from "@aeronautic/controls";
 *
 * declare const surface: ControlSurface;
 *
 * poseSurface(surface, 15);
 * ```
 */
export const poseSurface = (surface: ControlSurface, value: number) => {
  const node = surface.node;

  if (surface.motion === "rotation") {
    scratchTurn.setFromAxisAngle(AXIS_X, value * surface.scale);
    node.quaternion.multiplyQuaternions(surface.baseQuaternion, scratchTurn);
  } else {
    scratchAxis.copy(AXIS_X).applyQuaternion(surface.baseQuaternion);
    node.position
      .copy(surface.basePosition)
      .addScaledVector(scratchAxis, value * surface.scale);
  }
};
