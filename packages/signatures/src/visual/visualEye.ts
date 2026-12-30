import {
  nitsBehind,
  outlineOf,
  visualContrast,
  type VisualLook,
} from "./visualLook";

// Where the numbers are from: docs/design/visual-signature.md
// The Rust reader's `eye.rs` has these operations in this order

const { abs, max, min, sqrt } = Math;

/**
 * An aircraft is never as bright all over as what is behind it: its shadows and
 * glass show. What is left of its contrast when it matches on the whole
 */
const LEAST_CONTRAST = 0.02;

/** Of the contrast 5 % is left at the visibility, by its definition: -ln 0.05 */
const EXTINCTION = 2.996;

/** How near the last two steps toward a range are, as a share of it */
const CLOSE_ENOUGH = 1e-4;
const MOST_STEPS = 24;

/** Whoever looks, and through what air. */
export type VisualEye = {
  /** The meteorological visibility between them, in meters */
  visibilityMeters: number;

  /**
   * How much more contrast it needs than an observer in a laboratory, 2 by
   * default
   */
  fieldFactor?: number;

  /**
   * How well it searches, per second and steradian. By default 17,000, a pilot
   * who expects nothing; 140,000 is one who was told where to look
   */
  searchPerSteradianSecond?: number;
};

/**
 * What is left of a contrast at some share of the visibility: e^(-2.996 share).
 * An engine's own exponential differs in its last bits.
 * @hot
 */
const transmitted = (share: number): number => {
  const part = (EXTINCTION * share) / 256;
  let power =
    1 + part * (1 + part * (1 / 2 + part * (1 / 6 + part * (1 / 24))));

  for (let doubling = 0; doubling < 8; doubling++) power *= power;

  return 1 / power;
};

/** @hot */
const visibleContrast = (look: Readonly<VisualLook>): number =>
  max(abs(visualContrast(look)), LEAST_CONTRAST);

/**
 * The visibility is how far away a large black thing is seen, by its
 * definition, so what has no more contrast than that is not seen from farther.
 * @hot
 */
const farthestMeters = (
  look: Readonly<VisualLook>,
  eye: Readonly<VisualEye>,
): number => eye.visibilityMeters * max(abs(visualContrast(look)), 1);

/**
 * The least contrast of something small an observer sees, times its steradians.
 * @hot
 */
const smallThreshold = (dark: number): number => {
  const root = max(6.505e-4 * dark - 8.461e-4, 1.772e-4 * dark + 7.167e-5);

  return root * root;
};

/**
 * The least contrast of something large an observer sees.
 * @hot
 */
const largeThreshold = (dark: number): number =>
  max(7.633e-3 * dark - 7.174e-3, 2.72e-3);

/**
 * How much more is needed between small and large.
 * @hot
 */
const thresholdBend = (dark: number): number =>
  min(max(1.8 * (dark - 0.85), 0.2), 1.17);

/** @hot */
const darkness = (look: Readonly<VisualLook>): number =>
  1 / sqrt(sqrt(nitsBehind(look)));

/**
 * Whether an eye that looks straight at an aircraft sees it from some distance.
 * Several times cheaper than its range: ask this in a frame.
 * @param look How it looks, from `VisualSignature.look`
 * @param eye Who looks, and in what visibility
 * @param meters How far away it is
 * @returns Whether it can be seen, not whether it is noticed: see
 *   `visualSearchRate`
 * @example
 * ```ts
 * import { isVisible, type VisualLook } from "@aeronautic/signatures";
 *
 * export const isSeen = (look: VisualLook, meters: number) =>
 *   isVisible(look, { visibilityMeters: 30_000 }, meters);
 * ```
 * @hot
 */
export const isVisible = (
  look: Readonly<VisualLook>,
  eye: Readonly<VisualEye>,
  meters: number,
): boolean => {
  const dark = darkness(look);
  const large = largeThreshold(dark);
  const square = smallThreshold(dark) / outlineOf(look);
  const contrast = visibleContrast(look) / (eye.fieldFactor ?? 2);
  const linear = thresholdBend(dark) * sqrt(square * large);
  const left = contrast * transmitted(meters / eye.visibilityMeters);

  return (
    left - (large + (linear + square * meters) * meters) > 0 &&
    meters <= farthestMeters(look, eye)
  );
};

/**
 * How far away an eye that looks straight at an aircraft still sees it.
 * @param look How it looks, from `VisualSignature.look`
 * @param eye Who looks, and in what visibility
 * @returns The range, in meters
 * @example
 * ```ts
 * import {
 *   visualDetectionRangeMeters,
 *   type VisualLook,
 * } from "@aeronautic/signatures";
 *
 * export const seenFrom = (look: VisualLook) =>
 *   visualDetectionRangeMeters(look, { visibilityMeters: 30_000 });
 * ```
 * @hot
 */
export const visualDetectionRangeMeters = (
  look: Readonly<VisualLook>,
  eye: Readonly<VisualEye>,
): number => {
  const { visibilityMeters } = eye;
  const dark = darkness(look);
  const large = largeThreshold(dark);
  const square = smallThreshold(dark) / outlineOf(look);
  const contrast = visibleContrast(look) / (eye.fieldFactor ?? 2);
  const linear = thresholdBend(dark) * sqrt(square * large);
  const spare = contrast - large;

  if (spare <= 0) return 0;

  // Where it would be lost without air between
  const clear =
    (2 * spare) / (linear + sqrt(linear * linear + 4 * square * spare));
  let least = 0;
  let greatest = min(clear, farthestMeters(look, eye));
  let meters = greatest;

  // Newton's steps, or half of what is left where one leaves it
  for (let step = 0; step < MOST_STEPS; step++) {
    const left = contrast * transmitted(meters / visibilityMeters);
    const margin = left - (large + (linear + square * meters) * meters);
    const slope = -(
      (left * EXTINCTION) / visibilityMeters +
      linear +
      2 * square * meters
    );

    if (margin > 0) least = meters;
    else greatest = meters;

    const newton = meters - margin / slope;
    const isInside = newton > least && newton < greatest;
    const next = isInside ? newton : (least + greatest) * 0.5;
    const moved = abs(next - meters);

    meters = next;
    if (moved <= meters * CLOSE_ENOUGH) break;
  }

  return meters;
};

/**
 * How often an eye that scans the sky would find an aircraft. In a frame it
 * finds it with a chance of `1 - Math.exp(-rate * deltaSeconds)`.
 * @param look How it looks, from `VisualSignature.look`
 * @param eye Who looks, in what visibility, and how well it searches
 * @param meters How far away it is
 * @returns The rate, per second
 * @example
 * ```ts
 * import { visualSearchRate, type VisualLook } from "@aeronautic/signatures";
 *
 * const pilot = { visibilityMeters: 30_000 };
 *
 * export const isNoticed = (
 *   look: VisualLook,
 *   meters: number,
 *   deltaSeconds: number,
 * ) =>
 *   Math.random() <
 *   1 - Math.exp(-visualSearchRate(look, pilot, meters) * deltaSeconds);
 * ```
 * @hot
 */
export const visualSearchRate = (
  look: Readonly<VisualLook>,
  eye: Readonly<VisualEye>,
  meters: number,
): number => {
  const steradians = outlineOf(look) / (meters * meters);
  const contrast = min(visibleContrast(look), 1);

  return (
    (eye.searchPerSteradianSecond ?? 17_000) *
    steradians *
    contrast *
    transmitted(meters / eye.visibilityMeters)
  );
};
