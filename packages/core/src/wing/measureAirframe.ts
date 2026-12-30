import type { AirframeViews } from "../capture";
import { measureBody } from "./measure/body";
import { findRoot } from "./measure/root";
import { measureSecondary } from "./measure/secondary";
import { readStations } from "./measure/stations";
import { cutPods, fitTrapezoid, wingTable } from "./measure/wingTable";
import type { WingAirframe } from "./wingAirframe";
import { type WingShape, SHAPE_STATIONS, latticeLoading } from "./wingShape";

// From six depth views to a wing and a body
// See docs/design/core.md

/**
 * What six views say about an aircraft.
 */
export type MeasuredAirframe = {
  /**
   * The planform and body fitted to it, as the analytic dials. The aircraft's
   * mass and what cannot be seen, such as how sharp its leading edge is, are
   * left out
   */
  airframe: Omit<WingAirframe, "leadingEdgeSharpness">;

  /** The wing as it is, station by station */
  shape: WingShape;
};

/**
 * Measure the wing and the body from six depth views.
 * @param views The views, in the airframe's canonical frame
 * @returns The fitted dials and the wing's table
 * @example
 * ```tsx
 * import { captureViews, measureAirframe } from "@aeronautic/core";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const { airframe, shape } = measureAirframe(captureViews(model));
 *
 * console.log(airframe.spanMeters, shape.chordMeters);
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
