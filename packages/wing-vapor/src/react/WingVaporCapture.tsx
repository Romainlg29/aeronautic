import { useEffect, useLayoutEffect, useRef } from "react";
import type { Mesh, Object3D } from "three";
import type { MeasuredAirframe } from "@aeronautic/core";
import { captureAirframeAsync } from "../measure";
import type { SolvedLift } from "../solved/liftSpread";
import { useParentWingVapor } from "./wingVaporStore";

/** Props for `<WingVaporCapture>`: a model to measure, or a measurement. */
export type WingVaporCaptureProps = {
  /**
   * The model, measured by six depth views when it changes, a few
   * milliseconds a frame. Until then the vapour flies its settings
   */
  object?: Object3D | null;

  /**
   * Which of its meshes to measure. By default every visible one: leave out
   * the landing gear and the stores, which are not the shape the air flies
   * round
   */
  filter?: (mesh: Mesh) => boolean;

  /**
   * A measurement done ahead of time, in place of `object`: from
   * `captureAirframe`, or baked to JSON with `serializeCapture` and read back
   * with `deserializeCapture`
   */
  measured?: MeasuredAirframe | null;

  /**
   * What it lifts, captured ahead of time by the `flight-capture` command: from
   * `capturedLift` in `@aeronautic/flight-model`. Left out, the lift of the
   * straight wing that fits the shape best
   */
  lift?: SolvedLift | null;

  /** Called with the measurement once `object` is measured */
  onCapture?: (measured: MeasuredAirframe) => void;

  /** Called if measuring fails. Left out, the error is logged */
  onError?: (error: unknown) => void;
};

const report = (onError: WingVaporCaptureProps["onError"], error: unknown) => {
  if (onError) onError(error);
  else {
    console.error(
      "[aeronautic] <WingVaporCapture> could not measure its object:",
      error,
    );
  }
};

/**
 * Fly the `<WingVapor>` it sits in with a model's own shape: its wing station
 * by station, its planform and its body. The settings still win for whatever
 * they give.
 * @param props The model, or a measurement of it
 * @returns Nothing: its `<WingVapor>` flies it
 * @example
 * ```tsx
 * import {
 *   WingVapor,
 *   WingVaporCapture,
 *   WingVaporCone,
 * } from "@aeronautic/wing-vapor/react";
 * import type { Object3D } from "three";
 *
 * export const Transonic = ({ model }: { model: Object3D }) => (
 *   <WingVapor relativeHumidity={0.9}>
 *     <WingVaporCapture object={model} />
 *     <WingVaporCone />
 *   </WingVapor>
 * );
 * ```
 */
export const WingVaporCapture = (props: WingVaporCaptureProps): null => {
  const { object, measured, lift = null } = props;
  const vapor = useParentWingVapor("WingVaporCapture");

  // A filter or a callback written inline is new every render, and the
  // capture should not run again for it
  const latest = useRef(props);

  latest.current = props;

  useLayoutEffect(() => {
    if (!measured) return;

    vapor.setCapture(measured);

    return () => vapor.setCapture(null);
  }, [vapor, measured]);

  useLayoutEffect(() => {
    if (!lift) return;

    vapor.setLift(lift);

    return () => vapor.setLift(null);
  }, [vapor, lift]);

  useEffect(() => {
    if (!object || measured) return;

    const abort = new AbortController();

    captureAirframeAsync(object, {
      ...vapor.frameOptions,
      filter: latest.current.filter,
      signal: abort.signal,
    }).then(
      (capture) => {
        if (abort.signal.aborted) return;

        vapor.setCapture(capture);
        latest.current.onCapture?.(capture);
      },
      (error: unknown) => {
        if (!abort.signal.aborted) report(latest.current.onError, error);
      },
    );

    return () => {
      abort.abort();
      vapor.setCapture(null);
    };
  }, [vapor, object, measured]);

  return null;
};
