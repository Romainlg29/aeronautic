import { useEffect, useRef, useState } from "react";
import type { Object3D } from "three";
import type { WingVapor } from "../WingVapor";
import { captureAirframeAsync, type MeasuredAirframe } from "../measure";
import type { WingVaporProps } from "./wingVaporProps";

type CaptureProps = Pick<
  WingVaporProps,
  "capture" | "captureFilter" | "onCaptured" | "onCaptureError"
>;

const report = (props: CaptureProps, error: unknown) => {
  if (props.onCaptureError) {
    props.onCaptureError(error);
  } else {
    console.error(
      "[aeronautic] <WingVapor> could not measure its capture:",
      error,
    );
  }
};

/**
 * Measure a model a few milliseconds a frame, so a big one does not stall the
 * page.
 * @param vapor The vapour, for which way its aircraft faces
 * @param props The model, which meshes to measure and who to tell
 * @returns The measurement, once it is done
 * @internal
 */
export const useCapture = (
  vapor: WingVapor,
  props: CaptureProps,
): MeasuredAirframe | null => {
  const { capture } = props;

  // A filter or a callback written inline is new every render, and the
  // capture should not run again for it
  const latest = useRef(props);

  latest.current = props;

  // Kept with the model it measured, so a superseded capture reads as none
  const [result, setResult] = useState<{
    object: Object3D;
    measured: MeasuredAirframe;
  } | null>(null);

  useEffect(() => {
    if (!capture) return;

    const abort = new AbortController();

    captureAirframeAsync(capture, {
      ...vapor.frameOptions,
      filter: latest.current.captureFilter,
      signal: abort.signal,
    }).then(
      (measured) => {
        setResult({ object: capture, measured });
        latest.current.onCaptured?.(measured);
      },
      (error: unknown) => {
        if (!abort.signal.aborted) report(latest.current, error);
      },
    );

    return () => abort.abort();
  }, [vapor, capture]);

  return capture && result?.object === capture ? result.measured : null;
};
