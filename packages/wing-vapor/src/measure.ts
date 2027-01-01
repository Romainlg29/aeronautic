import {
  type CaptureOptions,
  captureViews,
  captureViewSteps,
  measureAirframe,
  type MeasuredAirframe,
  runAsync,
} from "@aeronautic/core";
import type { Object3D } from "three";

/**
 * Take six depth views of a model and measure it: the one call most scenes
 * need. Pass the result's `shape` to the vapour, and spread its `airframe`
 * into yours.
 * @param object The model
 * @param options Its frame, the resolution and which meshes to keep
 * @returns The fitted dials and the wing's table
 * @example
 * ```tsx
 * import { captureAirframe, WingVapor } from "@aeronautic/wing-vapor";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const capture = captureAirframe(model, { resolution: 256 });
 *
 * new WingVapor({ capture });
 * ```
 */
export const captureAirframe = (
  object: Object3D,
  options: CaptureOptions = {},
): MeasuredAirframe => measureAirframe(captureViews(object, options));

/**
 * `captureAirframe`, a few milliseconds at a time, so a big model measures
 * without dropping a frame. The rasterising yields back to the page whenever
 * it has used its budget; the measuring after it is a millisecond or two.
 * @param object The model
 * @param options As for `captureAirframe`, plus how long each slice may run
 *   and a signal to give up on
 * @returns The fitted dials and the wing's table
 * @example
 * ```tsx
 * import { captureAirframeAsync, WingVapor } from "@aeronautic/wing-vapor";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const capture = await captureAirframeAsync(model, {
 *   budgetMilliseconds: 4,
 * });
 *
 * new WingVapor({ capture });
 * ```
 */
export const captureAirframeAsync = async (
  object: Object3D,
  options: CaptureOptions & {
    budgetMilliseconds?: number;
    signal?: AbortSignal;
  } = {},
): Promise<MeasuredAirframe> =>
  measureAirframe(
    await runAsync(
      captureViewSteps(object, options),
      options.budgetMilliseconds,
      options.signal,
    ),
  );
