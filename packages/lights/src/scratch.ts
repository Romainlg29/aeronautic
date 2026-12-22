import { SightLine } from "@aeronautic/core";
import { Matrix4, Vector3 } from "three";

/** @internal */
export const sight = new SightLine();

/** @internal */
export const scratchMatrix = new Matrix4();

/** @internal */
export const scratchPosition = new Vector3();

/** @internal */
export const scratchVector = new Vector3();

/** @internal */
export const scratchU = new Vector3();

/** @internal */
export const scratchV = new Vector3();

/** @internal */
export const scratchRgb: [number, number, number] = [0, 0, 0];
