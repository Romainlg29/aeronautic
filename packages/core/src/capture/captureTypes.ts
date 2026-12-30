import type { Mesh } from "three";

/**
 * One axis's pair of views: the nearest and furthest surface at every pixel.
 */
export type DepthView = {
  /** Which axis it looks down: 0 x, 1 y, 2 z */
  axis: 0 | 1 | 2;

  /** The two axes across it, in order, and the pixels along each */
  across: [number, number];
  width: number;
  height: number;

  /**
   * Where pixel (0, 0)'s corner is on the two axes across, and how big a
   * pixel is, in metres
   */
  origin: [number, number];
  cellMeters: number;

  /**
   * The least and greatest coordinate along the axis, per pixel. NaN where
   * nothing was hit
   */
  near: Float32Array;
  far: Float32Array;

  /**
   * On the view from above, the open air between two things one over the other,
   * a tail over a wing: from the lower one's top to the higher one's bottom,
   * NaN where there is none
   */
  gap?: { bottom: Float32Array; top: Float32Array };
};

/**
 * The six views, and the box they were taken in.
 */
export type AirframeViews = {
  /** Looking along x (ahead and astern), y (from below and above) and z */
  front: DepthView;
  top: DepthView;
  side: DepthView;

  min: [number, number, number];
  max: [number, number, number];
};

/**
 * Which way the airframe's frame faces on the object it is captured from.
 */
export type CaptureFrame = {
  /** The frame's origin, in the object's frame */
  position?: readonly [number, number, number];

  /** Which way it flies, by default -Z, and which way is up, by default +Y */
  forward?: readonly [number, number, number];
  up?: readonly [number, number, number];
};

/**
 * How to take the views.
 */
export type CaptureOptions = CaptureFrame & {
  /** Pixels along the longest side of the box. 128 is about 14 cm on a fighter */
  resolution?: number;

  /**
   * Which meshes to keep. By default every visible one: hide the landing gear
   * and the stores first, or leave them out here, as they are not the shape
   * the air flies round
   */
  filter?: (mesh: Mesh) => boolean;
};
