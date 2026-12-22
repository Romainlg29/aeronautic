import { SightLine } from "@aeronautic/core";
import { Matrix4, Vector3 } from "three";

/** @internal */
export const sight = new SightLine();

/** @internal */
export const scratchMatrix = new Matrix4();

/** @internal */
export const scratchOrigin = new Vector3();

/** @internal */
export const scratchPosition = new Vector3();

/** @internal */
export const scratchCamera = new Vector3();

/** @internal */
export const scratchWorld = new Vector3();

/** @internal */
export const scratchDirection = new Vector3();

/** @internal */
export const scratchRelative = new Vector3();

/** @internal */
export const scratchSide = new Vector3();

/** @internal */
export const scratchLeft = new Vector3();

/** @internal */
export const scratchRight = new Vector3();

/** @internal */
export const scratchPoint = new Vector3();

/** @internal */
export const scratchNext = new Vector3();

/** @internal */
export const scratchToward = new Vector3();

/** @internal */
export const scratchSun = new Vector3();

/** @internal */
export const scratchAlong = new Vector3();

/** @internal */
export const scratchAcross = new Vector3();

/** @internal */
export const sectionRgb: [number, number, number] = [0, 0, 0];

/** @internal */
export const glintRgb: [number, number, number] = [0, 0, 0];

/** @internal */
export const scratchRgb: [number, number, number] = [0, 0, 0];
