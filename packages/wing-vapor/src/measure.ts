import {
  type AirframeViews,
  type CaptureOptions,
  captureViews,
  runAsync,
  captureViewSteps,
} from "@aeronautic/core";
import type { Object3D } from "three";
import { measureBody } from "./measure/body";
import { findRoot } from "./measure/root";
import { readStations } from "./measure/stations";
import { cutPods, fitTrapezoid, wingTable } from "./measure/wingTable";
import { measureSecondary } from "./measure/secondary";
import type { VaporAirframe } from "./types";
import { type WingShape, SHAPE_STATIONS, latticeLoading } from "./wingShape";

// From six depth views to a wing and a body
// See docs/design/wing-vapor.md

/**
 * What six views say about an aircraft.
 */
export type MeasuredAirframe = {
  /**
   * The planform and body fitted to it, as the analytic dials. The aircraft's
   * mass and what cannot be seen, such as how sharp its leading edge is, are
   * left out
   */
  airframe: Pick<
    VaporAirframe,
    | "spanMeters"
    | "rootChordMeters"
    | "tipChordMeters"
    | "leadingEdgeSweepRadians"
    | "apexMeters"
    | "wingHeightMeters"
    | "dihedralRadians"
    | "thickness"
    | "rootSpanMeters"
    | "noseMeters"
    | "fuselageLengthMeters"
    | "fuselageRadiusMeters"
    | "fuselageHeightMeters"
  >;

  /** The wing as it is, station by station */
  shape: WingShape;
};

/**
 * Measure the wing and the body from six depth views.
 * @param views The views, in the airframe's canonical frame
 * @returns The fitted dials and the wing's table
 * @example
 * ```tsx
 * import { captureViews } from "@aeronautic/core";
 * import { measureAirframe, WingVapor } from "@aeronautic/wing-vapor";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const { airframe, shape } = measureAirframe(captureViews(model));
 *
 * new WingVapor({ airframe, shape });
 * ```
 */
export const measureAirframe = (views: AirframeViews): MeasuredAirframe => {
  const { top } = views;
  const semispanMeters = Math.max(
    Math.abs(views.min[2]),
    Math.abs(views.max[2]),
  );
  const seen = readStations(top, semispanMeters);
  const rootStation = findRoot(seen);
  const cut = cutPods(seen, rootStation);
  const fit = fitTrapezoid(cut, rootStation);
  const shape = wingTable(cut, fit, rootStation);

  shape.loading.set(latticeLoading(shape));
  shape.secondary = measureSecondary(cut.columns, rootStation, semispanMeters);

  return {
    airframe: {
      spanMeters: semispanMeters * 2,
      rootChordMeters: Math.max(
        fit.trailingMeters - fit.apexMeters,
        top.cellMeters,
      ),
      tipChordMeters: shape.chordMeters[SHAPE_STATIONS - 1],
      leadingEdgeSweepRadians: Math.atan(fit.tanSweep),
      apexMeters: fit.apexMeters,
      wingHeightMeters: fit.heightMeters,
      dihedralRadians: Math.atan(fit.tanDihedral),
      thickness: fit.thickness,
      rootSpanMeters: shape.rootSpanMeters,
      ...measureBody(top, shape.rootSpanMeters),
    },
    shape,
  };
};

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
 * const { airframe, shape } = captureAirframe(model, { resolution: 256 });
 *
 * new WingVapor({ airframe, shape });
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
 * const { airframe, shape } = await captureAirframeAsync(model, {
 *   budgetMilliseconds: 4,
 * });
 *
 * new WingVapor({ airframe, shape });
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
