import { Matrix4, Vector3 } from "three";
import type { CaptureFrame } from "./captureTypes";

/**
 * The matrix from the canonical frame (x aft, y up, z along the span) to the
 * object's frame.
 * @param frame Where the frame sits and which way it faces
 * @returns The matrix
 * @example
 * ```tsx
 * import { canonicalFrame } from "@aeronautic/core";
 * import { Vector3 } from "three";
 *
 * const toCanonical = canonicalFrame({ forward: [0, 0, -1], up: [0, 1, 0] });
 *
 * new Vector3(0, 0, -10).applyMatrix4(toCanonical);
 * ```
 */
export const canonicalFrame = (frame: CaptureFrame = {}): Matrix4 => {
  const aft = new Vector3()
    .fromArray(frame.forward ?? [0, 0, -1])
    .normalize()
    .negate();

  if (!Number.isFinite(aft.x) || aft.lengthSq() === 0) {
    aft.set(0, 0, 1);
  }

  const up = new Vector3().fromArray(frame.up ?? [0, 1, 0]);

  up.addScaledVector(aft, -up.dot(aft));

  if (up.lengthSq() < 1e-8) {
    up.set(0, 1, 0).addScaledVector(aft, -aft.y);
  }

  up.normalize();

  const span = new Vector3().crossVectors(aft, up);

  return new Matrix4()
    .makeBasis(aft, up, span)
    .setPosition(new Vector3().fromArray(frame.position ?? [0, 0, 0]));
};
