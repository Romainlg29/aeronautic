import { plumeLod, PLUME_LOD_CULLED } from "./plumeLevels";
import { Frustum, Vector3, type Camera } from "three";
import type { AfterburnerBatch } from "./AfterburnerBatch";
import {
  scratchPosition,
  scratchMatrix,
  scratchRotation,
  scratchScale,
} from "./scratch";
import type { AfterburnerNozzle, Vector3Like } from "./AfterburnerNozzle";
import { writeStatic } from "./batchGeometry";
import {
  worldElements,
  STATIC_STRIDE,
  DYNAMIC_STRIDE,
  PLACE,
  ROTATION,
} from "./batchLayout";
import { anchorAdrift } from "./plumeAnchor";
import { jetState } from "./jetState";

// Close enough to the throttle asked for to stop easing
const RESPONSE_SETTLED = 1e-4;

// How much nearer, as a share, a plume must be than the one drawn after it
// before the two are swapped
const SORT_TOLERANCE = 0.02;

/** @internal */
export const scratchFrustum = new Frustum();

const scratchCenter = new Vector3();

/**
 * The world matrix in the shader's frame, the plume running down its +X.
 *
 * The nozzle's +Z becomes the shader's +X and its +Y stays up: a quarter turn
 * about Y, which only moves columns about.
 * @param nozzle The nozzle
 * @returns Its drawn matrix's elements
 */
const drawnElements = (nozzle: AfterburnerNozzle): ArrayLike<number> => {
  const world = worldElements(nozzle);
  const drawn = nozzle._drawnFrame;

  for (let row = 0; row < 4; row++) {
    drawn[row] = world[8 + row] ?? 0;
    drawn[4 + row] = world[4 + row] ?? 0;
    drawn[8 + row] = -(world[row] ?? 0);
    drawn[12 + row] = world[12 + row] ?? 0;
  }

  return drawn;
};

/**
 * How far a point is from a plume's axis, the segment from its nozzle out to
 * its reach along the drawn matrix's +X.
 * @param elements The nozzle's world matrix
 * @param reach How far the plume is drawn, in metres
 * @param point The point, in world space
 * @returns The distance, in metres
 * @internal
 */
export const axisDistance = (
  elements: ArrayLike<number>,
  reach: number,
  point: Vector3Like,
): number => {
  const dx = point.x - elements[12];
  const dy = point.y - elements[13];
  const dz = point.z - elements[14];

  // The matrix's +X, scale and all, as a unit vector
  const length = Math.hypot(elements[0], elements[1], elements[2]) || 1;
  const ax = elements[0] / length;
  const ay = elements[1] / length;
  const az = elements[2] / length;

  const along = Math.min(Math.max(dx * ax + dy * ay + dz * az, 0), reach);

  return Math.hypot(dx - ax * along, dy - ay * along, dz - az * along);
};

/**
 * How far a nozzle's plume is drawn. The whole jet is worked out for it, so
 * it is kept until what it depends on changes.
 * @param batch Whose it is
 * @param nozzle The nozzle
 * @returns Metres from its exit
 * @internal
 */
const reach = (batch: AfterburnerBatch, nozzle: AfterburnerNozzle): number => {
  if (
    nozzle._reachProfile !== batch._profileVersion ||
    nozzle._reachDrawn !== nozzle._drawn ||
    nozzle._reachScale !== nozzle._scale ||
    nozzle._reachParams !== nozzle._params
  ) {
    nozzle._reachProfile = batch._profileVersion;
    nozzle._reachDrawn = nozzle._drawn;
    nozzle._reachScale = nozzle._scale;
    nozzle._reachParams = nozzle._params;
    nozzle._reach = jetState(
      nozzle._params,
      nozzle._drawn,
      batch._profile,
      nozzle._scale,
    ).reachMeters;
  }

  return nozzle._reach;
};

/**
 * Put the instances in draw order, furthest plume first: they blend over one
 * another with no depth test. Slots are only rewritten when two are out of
 * order by more than a little, so plumes side by side do not swap every frame.
 * @param batch Whose it is
 * @param camera The camera the frame is drawn from
 * @internal
 */
export const sort = (batch: AfterburnerBatch, camera: Camera) => {
  const nozzles = batch._nozzles;

  if (nozzles.length < 2) {
    return;
  }

  camera.getWorldPosition(scratchPosition);

  for (const nozzle of nozzles) {
    nozzle._depth = axisDistance(
      nozzle._written,
      reach(batch, nozzle),
      scratchPosition,
    );
  }

  let ordered = true;

  for (let index = 1; index < nozzles.length; index++) {
    const before = nozzles[index - 1]._depth;
    const after = nozzles[index]._depth;

    if (after > before * (1 + SORT_TOLERANCE)) {
      ordered = false;
      break;
    }
  }

  if (ordered) {
    return;
  }

  const count = nozzles.length;
  const statics = batch._static.array.slice(0, count * STATIC_STRIDE);
  const dynamics = batch._dynamic.array.slice(0, count * DYNAMIC_STRIDE);

  const sorted = nozzles
    .slice()
    .sort((first, second) => second._depth - first._depth);

  sorted.forEach((nozzle, slot) => {
    const from = nozzle._slot;

    batch._static.array.set(
      statics.subarray(from * STATIC_STRIDE, (from + 1) * STATIC_STRIDE),
      slot * STATIC_STRIDE,
    );
    batch._dynamic.array.set(
      dynamics.subarray(from * DYNAMIC_STRIDE, (from + 1) * DYNAMIC_STRIDE),
      slot * DYNAMIC_STRIDE,
    );

    nozzle._slot = slot;
  });

  batch._nozzles = sorted;

  batch.markStatic(0);
  batch.markStatic(count - 1);
  batch.markDynamic(0);
  batch.markDynamic(count - 1);
};

/**
 * Ease every nozzle's drawn throttle toward the one asked for.
 * @param batch Whose it is
 * @param deltaSeconds How far the flame's clock moved this frame
 * @internal
 */
export const respond = (batch: AfterburnerBatch, deltaSeconds: number) => {
  const follow =
    batch.responseSeconds > 0
      ? 1 - Math.exp(-deltaSeconds / batch.responseSeconds)
      : 1;

  for (const nozzle of batch._nozzles) {
    const gap = nozzle._throttle - nozzle._drawn;

    if (gap === 0) {
      continue;
    }

    nozzle._drawn =
      Math.abs(gap) < RESPONSE_SETTLED
        ? nozzle._throttle
        : nozzle._drawn + gap * follow;

    batch._writeThrottle(nozzle);
  }
};

/**
 * Follow every nozzle's world matrix, writing only the ones that moved
 * @internal
 */
export const place = (batch: AfterburnerBatch) => {
  const nozzles = batch._nozzles;

  if (nozzles.length === 0) {
    return;
  }

  // Measured from an anchor near the nozzles, so a float resolves
  // millimetres even when the scene is planet sized
  const first = drawnElements(nozzles[0]);

  if (
    !batch._anchored ||
    anchorAdrift(batch._anchor, first[12], first[13], first[14])
  ) {
    batch._anchor.set(first[12], first[13], first[14]);
    batch._anchored = true;

    batch.mesh.matrixWorld.makeTranslation(batch._anchor);

    // Every origin is measured from the anchor, so all of them move
    for (const nozzle of nozzles) {
      nozzle._written.fill(Number.NaN);
    }
  }

  for (const nozzle of nozzles) {
    const elements = drawnElements(nozzle);
    const written = nozzle._written;

    let moved = false;

    for (let index = 0; index < 16; index++) {
      if (elements[index] !== written[index]) {
        moved = true;
        break;
      }
    }

    if (!moved) {
      continue;
    }

    written.set(elements);

    scratchMatrix.fromArray(elements);
    scratchMatrix.decompose(scratchPosition, scratchRotation, scratchScale);

    const offset = nozzle._slot * DYNAMIC_STRIDE;
    const array = batch._dynamic.array;

    array[offset + PLACE] = scratchPosition.x - batch._anchor.x;
    array[offset + PLACE + 1] = scratchPosition.y - batch._anchor.y;
    array[offset + PLACE + 2] = scratchPosition.z - batch._anchor.z;

    array[offset + ROTATION] = scratchRotation.x;
    array[offset + ROTATION + 1] = scratchRotation.y;
    array[offset + ROTATION + 2] = scratchRotation.z;
    array[offset + ROTATION + 3] = scratchRotation.w;

    batch.markDynamic(nozzle._slot);

    // A scaled nozzle is a bigger engine: every length in it scales
    const scale = (scratchScale.x + scratchScale.y + scratchScale.z) / 3;

    if (scale !== nozzle._scale) {
      nozzle._scale = scale;
      writeStatic(batch, nozzle);
    }
  }
};

/**
 * Hand whatever changed to the GPU, and no more
 * @internal
 */
export const upload = (batch: AfterburnerBatch) => {
  if (batch._staticTo > batch._staticFrom) {
    batch._static.clearUpdateRanges();
    batch._static.addUpdateRange(
      batch._staticFrom * STATIC_STRIDE,
      (batch._staticTo - batch._staticFrom) * STATIC_STRIDE,
    );
    batch._static.needsUpdate = true;

    batch._staticFrom = Infinity;
    batch._staticTo = 0;
  }

  if (batch._dynamicTo > batch._dynamicFrom) {
    batch._dynamic.clearUpdateRanges();
    batch._dynamic.addUpdateRange(
      batch._dynamicFrom * DYNAMIC_STRIDE,
      (batch._dynamicTo - batch._dynamicFrom) * DYNAMIC_STRIDE,
    );
    batch._dynamic.needsUpdate = true;

    batch._dynamicFrom = Infinity;
    batch._dynamicTo = 0;
  }
};

/**
 * Which tier a nozzle was last drawn at, from the camera's place and frustum in
 * the scratch objects.
 * @param batch Whose it is
 * @param nozzle The nozzle
 * @param screenScale Metres one screen height covers at one metre out
 * @returns One of the `PLUME_LOD_*` tiers
 * @internal
 */
export const tierOf = (
  batch: AfterburnerBatch,
  nozzle: AfterburnerNozzle,
  screenScale: number,
): number => {
  const elements = nozzle._written;
  const reachMeters = reach(batch, nozzle);

  scratchCenter.set(elements[12], elements[13], elements[14]);

  for (const plane of scratchFrustum.planes) {
    if (plane.distanceToPoint(scratchCenter) < -reachMeters) {
      return PLUME_LOD_CULLED;
    }
  }

  const distanceMeters = scratchCenter.distanceTo(scratchPosition);

  return plumeLod(reachMeters, distanceMeters, screenScale, batch);
};
