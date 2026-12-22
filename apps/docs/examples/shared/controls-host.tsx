import { useThree } from "@react-three/fiber";
import { createContext, type FC, useLayoutEffect } from "react";
import type { PerspectiveCamera } from "three";

/**
 * Where an example's controls go when they are not to be laid over its canvas:
 * the playground's sidebar. Null leaves them on the canvas, as in the docs.
 */
export const ControlsHostContext = createContext<HTMLElement | null>(null);

/** The sidebar's width with its margins, and the windows wide enough for it. */
const SIDEBAR_PIXELS = 352;
const SIDEBAR_WINDOW_PIXELS = 601;

/** How much of a phone's window the sheet takes when it opens. */
const SHEET_SHARE = 0.45;

/**
 * Centres the camera's picture in what the playground's sidebar leaves of the
 * window, or its sheet on a phone. Drawn inside the canvas.
 */
export const ClearOfHost: FC<{ hosted: boolean }> = ({ hosted }) => {
  const camera = useThree((state) => state.camera as PerspectiveCamera);
  const { width, height } = useThree((state) => state.size);

  useLayoutEffect(() => {
    if (!hosted) return;

    const isPhone = width < SIDEBAR_WINDOW_PIXELS;
    const left = isPhone ? 0 : -SIDEBAR_PIXELS / 2;
    const top = isPhone ? (SHEET_SHARE * height) / 2 : 0;

    camera.setViewOffset(width, height, left, top, width, height);

    return () => camera.clearViewOffset();
  }, [camera, hosted, width, height]);

  return null;
};
