import type { Vector3Like } from "three";
import { SignatureSquare } from "../signature/SignatureSquare";
import { SQUARE_METERS } from "../signature/squareMeters";
import { COEFFICIENTS, type VisualLight } from "./visualLight";
import type { VisualLook } from "./visualLook";

const { max } = Math;

/** An outline, what light it sends back, and how that changes with the light */
export const ENTRY_BYTES = COEFFICIENTS + 1;

const createLook = (): VisualLook => ({
  squareMeters: 0,
  candelas: 0,
  backgroundNits: 0,
});

/** The wavelengths that the eye sees: the one band of a `.visual` file. */
export type VisualBand = {
  name: string;
  leastMicrometers: number;
  greatestMicrometers: number;
};

/** What an eye looks at. Keep one for each aircraft. */
export type VisualSource = {
  /** The number of the aircraft's state, from `VisualSignature.state` */
  state: number;

  /** What light it flies in, from `visualLight` */
  light: VisualLight;
};

/**
 * How an aircraft looks to the eye, from any side and in any light. A lookup
 * gives the same bits as the Rust reader, `aeronautic-visual-signature`.
 * @example
 * ```ts
 * import {
 *   visualDetectionRangeMeters,
 *   type VisualSignature,
 *   type VisualSource,
 * } from "@aeronautic/signatures";
 * import type { Vector3 } from "three";
 *
 * // Toward an eye, in the aircraft's own frame
 * export const seenFrom = (
 *   jet: VisualSignature,
 *   source: VisualSource,
 *   toEye: Vector3,
 * ) =>
 *   visualDetectionRangeMeters(jet.look(source, toEye), {
 *     visibilityMeters: 30_000,
 *   });
 * ```
 */
export class VisualSignature extends SignatureSquare<VisualBand> {
  /**
   * -1 for the right side of an aircraft whose left is in the file: the light
   * then comes from the other side
   */
  protected mirror = 1;

  /**
   * How large and how bright it is, toward an eye.
   * @param source The number of its state, from `state`, and the light it flies
   *   in, from `visualLight`
   * @param toward The way from the aircraft to the eye in the aircraft's own
   *   frame, nose to -Z and +Y up. Of any length but zero
   * @param target Where to write it. Pass your own in a frame, as the default
   *   is a new object
   * @returns The target
   * @hot
   */
  look(
    source: Readonly<VisualSource>,
    toward: Vector3Like,
    target: VisualLook = createLook(),
  ): VisualLook {
    const { light } = source;
    const { entries } = this;

    this.seek(source.state, 0, toward);
    this.mirror = toward.x > 0 && this.isSymmetric ? -1 : 1;

    const first = this.corner * ENTRY_BYTES;
    const second = first + ENTRY_BYTES;
    const third = first + this.side * ENTRY_BYTES;
    const fourth = third + ENTRY_BYTES;
    const squareMeters =
      this.weightAboveBefore * SQUARE_METERS[entries[first]] +
      this.weightAboveAfter * SQUARE_METERS[entries[second]] +
      this.weightBelowBefore * SQUARE_METERS[entries[third]] +
      this.weightBelowAfter * SQUARE_METERS[entries[fourth]];
    const returned =
      this.returned(first, this.weightAboveBefore, light) +
      this.returned(second, this.weightAboveAfter, light) +
      this.returned(third, this.weightBelowBefore, light) +
      this.returned(fourth, this.weightBelowAfter, light);

    target.squareMeters = squareMeters;
    target.candelas = returned - squareMeters * light.backgroundNits;
    target.backgroundNits = light.backgroundNits;

    return target;
  }

  /**
   * The candelas that one entry sends back, times its weight. Never below 0, as
   * few shapes of light make of a sun that is behind it.
   * @hot
   */
  protected returned(at: number, weight: number, light: VisualLight): number {
    const { coefficients } = light;
    const even =
      this.share(at, 1) * coefficients[1] +
      this.share(at, 2) * coefficients[2] +
      this.share(at, 4) * coefficients[4] +
      this.share(at, 7) * coefficients[7] +
      this.share(at, 8) * coefficients[8];
    const odd =
      this.share(at, 3) * coefficients[3] +
      this.share(at, 5) * coefficients[5] +
      this.share(at, 6) * coefficients[6];
    const nits = max(coefficients[0] + (even + this.mirror * odd) / 127, 0);

    return weight * SQUARE_METERS[this.entries[at + 1]] * nits;
  }

  /**
   * A signed byte: how much of one shape of light an entry sends back.
   * @hot
   */
  protected share(at: number, shape: number): number {
    return (this.entries[at + 1 + shape] << 24) >> 24;
  }
}
