import { Matrix4, Quaternion, Vector3 } from "three";

// Reused every frame, so following the nozzles allocates nothing

/** @internal */
export const scratchPosition = new Vector3();

/** @internal */
export const scratchRotation = new Quaternion();

/** @internal */
export const scratchScale = new Vector3();

/** @internal */
export const scratchMatrix = new Matrix4();

/** @internal */
export const scratchOffset = new Matrix4();

/** @internal */
export const unitScale = new Vector3(1, 1, 1);
