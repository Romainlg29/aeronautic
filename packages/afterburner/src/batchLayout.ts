import type { Color, InstancedInterleavedBuffer } from "three";
import type { AfterburnerNozzle } from "./AfterburnerNozzle";
import { scratchOffset, unitScale } from "./scratch";

// One nozzle's instance, as the material reads it
// See docs/design/afterburner.md
/** @internal */
export const STATIC_STRIDE = 28;

/** @internal */
export const SHAPE = 0;

/** @internal */
export const THERMO = 4;

/** @internal */
export const OPTICS = 8;

/** @internal */
export const BAND = 12;

/** @internal */
export const MOTION = 16;

/** @internal */
export const OUTLINE = 20;

/** @internal */
export const OUTLINE_FIT = 24;

// Dynamic: where the nozzle is, which way it points, and how hard it runs
/** @internal */
export const DYNAMIC_STRIDE = 8;

/** @internal */
export const PLACE = 0;

/** @internal */
export const ROTATION = 4;

/** @internal */
export const worldElements = (nozzle: AfterburnerNozzle): ArrayLike<number> => {
  const base = nozzle.object?.matrixWorld ?? nozzle.matrix;
  const { position, quaternion } = nozzle;

  // Most nozzles sit on their object's origin, and pay nothing for it
  if (
    position.x === 0 &&
    position.y === 0 &&
    position.z === 0 &&
    quaternion.x === 0 &&
    quaternion.y === 0 &&
    quaternion.z === 0
  ) {
    return base.elements;
  }

  scratchOffset.compose(position, quaternion, unitScale);

  return nozzle._world.multiplyMatrices(base, scratchOffset).elements;
};

/**
 * Write a colour and the float after it.
 * @param array Where
 * @param offset At which float
 * @param color The colour
 * @param extra What rides in its alpha
 * @internal
 */
export const writeColor = (
  array: Float32Array | ArrayLike<number>,
  offset: number,
  color: Pick<Color, "r" | "g" | "b">,
  extra: number,
) => {
  const target = array as Float32Array;

  target[offset] = color.r;
  target[offset + 1] = color.g;
  target[offset + 2] = color.b;
  target[offset + 3] = extra;
};

/**
 * Copy one instance over another.
 * @param buffer The buffer
 * @param from The slot to copy
 * @param to The slot to copy it to
 * @param stride Floats per slot
 * @internal
 */
export const copySlot = (
  buffer: InstancedInterleavedBuffer,
  from: number,
  to: number,
  stride: number,
) => {
  const array = buffer.array as Float32Array;

  array.copyWithin(to * stride, from * stride, (from + 1) * stride);
};
