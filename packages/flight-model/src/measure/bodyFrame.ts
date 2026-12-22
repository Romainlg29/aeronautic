import { canonicalFrame, type CaptureFrame } from "@aeronautic/core";
import { Matrix3, Matrix4, Quaternion, Vector3 } from "three";

/**
 * The body's axes in the model's frame: x right, y up, z aft.
 * @param frame Which way the model faces
 * @returns The turn from one to the other
 * @internal
 */
export const bodyFrame = (frame: CaptureFrame = {}): Quaternion => {
  const canonical = new Matrix3().setFromMatrix4(canonicalFrame(frame));
  const [ax, ay, az, ux, uy, uz, lx, ly, lz] = canonical.elements;

  return new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(
      new Vector3(-lx, -ly, -lz),
      new Vector3(ux, uy, uz),
      new Vector3(ax, ay, az),
    ),
  );
};
