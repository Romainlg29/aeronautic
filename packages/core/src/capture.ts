import type { Object3D } from "three";
import type { AirframeViews, CaptureOptions } from "./capture/captureTypes";
import { collectTriangleSteps } from "./capture/collectTriangles";
import { depthViewSteps } from "./capture/depthViews";
import { run } from "./capture/steps";

export { canonicalFrame } from "./capture/canonicalFrame";
export type {
  AirframeViews,
  CaptureFrame,
  CaptureOptions,
  DepthView,
} from "./capture/captureTypes";
export {
  collectTriangleSteps,
  collectTriangles,
} from "./capture/collectTriangles";
export { depthViewSteps, depthViews } from "./capture/depthViews";
export { readCapture, type CapturedShape } from "./capture/readCapture";
export { run, runAsync } from "./capture/steps";

/**
 * Take the six views of a model.
 * @param object The model, or any node of it
 * @param options The airframe's frame on it, the resolution and which meshes
 *   to keep
 * @returns The views
 * @example
 * ```tsx
 * import { captureViews } from "@aeronautic/core";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const views = captureViews(model, { resolution: 256 });
 *
 * console.log(views.front.cellMeters);
 * ```
 */
export const captureViews = (
  object: Object3D,
  options: CaptureOptions = {},
): AirframeViews => run(captureViewSteps(object, options));

/**
 * `captureViews`, as steps.
 * @param object The model, or any node of it
 * @param options The airframe's frame on it, the resolution and which meshes
 *   to keep
 * @yields {void} Between slices of the work
 * @returns The views
 * @example
 * ```tsx
 * import { captureViewSteps, runAsync } from "@aeronautic/core";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const steps = captureViewSteps(model);
 * const views = await runAsync(steps);
 *
 * console.log(views.top.width);
 * ```
 */
export const captureViewSteps = function* captureViewSteps(
  object: Object3D,
  options: CaptureOptions = {},
): Generator<void, AirframeViews> {
  const triangles = yield* collectTriangleSteps(object, options);

  return yield* depthViewSteps(triangles, options.resolution ?? 128);
};
