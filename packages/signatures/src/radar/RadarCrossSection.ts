import type { Vector3Like } from "three";
import {
  type SignatureContents,
  SignatureSquare,
} from "../signature/SignatureSquare";
import type { RadarLook } from "./radarLook";

const { fround } = Math;

const LEVELS = 256;
const LEAST_SQUARE_METERS = 1e-6;
const HALF_DECIBEL = 1.122_018_454_301_963_3;
const FLUCTUATION_STEPS = 64;

/** The square meters that each byte stands for, half a decibel apart */
const createLevels = (): Float32Array => {
  const levels = new Float32Array(LEVELS);
  let squareMeters = LEAST_SQUARE_METERS;

  for (let level = 0; level < LEVELS; level++) {
    levels[level] = squareMeters;
    squareMeters *= HALF_DECIBEL;
  }

  return levels;
};

const SQUARE_METERS = /* @__PURE__ */ createLevels();

const createLook = (): RadarLook => ({ squareMeters: 0, fluctuation: 0 });

/** The frequencies that a radar of one kind works at. */
export type RadarBand = {
  name: string;
  leastGigahertz: number;
  greatestGigahertz: number;
};

/** What `readRadarCrossSection` found in a file. */
export type RadarCrossSectionContents = SignatureContents<RadarBand>;

/**
 * How large an aircraft looks to a radar, from any side. A lookup gives the
 * same bits as the Rust reader, `aeronautic-radar-cross-section`.
 * @example
 * ```ts
 * import type { RadarCrossSection, RadarLook } from "@aeronautic/signatures";
 * import type { Vector3 } from "three";
 *
 * const look: RadarLook = { squareMeters: 0, fluctuation: 0 };
 *
 * // In a frame: state 0, band 0, and nothing is allocated
 * export const sizeSeen = (jet: RadarCrossSection, toRadar: Vector3) =>
 *   jet.look(0, 0, toRadar, look).squareMeters;
 * ```
 */
export class RadarCrossSection extends SignatureSquare<RadarBand> {
  /**
   * What a radar gets back.
   * @param state The state's number, from `state`
   * @param band The band's number, from `band`
   * @param toward The way from the aircraft to the radar in the aircraft's own
   *   frame, nose to -Z and +Y up. Of any length but zero
   * @param target Where to write it. Pass your own in a frame, as the default
   *   is a new object
   * @returns The target
   * @hot
   */
  look(
    state: number,
    band: number,
    toward: Vector3Like,
    target: RadarLook = createLook(),
  ): RadarLook {
    this.seek(state, band, toward);

    target.squareMeters = 0;
    target.fluctuation = 0;
    this.blend(target, this.corner, this.weightAboveBefore);
    this.blend(target, this.corner + 1, this.weightAboveAfter);
    this.blend(target, this.corner + this.side, this.weightBelowBefore);
    this.blend(target, this.corner + this.side + 1, this.weightBelowAfter);

    return target;
  }

  /** @hot */
  protected blend(target: RadarLook, entry: number, weight: number) {
    const squareMeters = SQUARE_METERS[this.entries[entry * 2]];
    const fluctuation = this.entries[entry * 2 + 1];

    target.squareMeters = fround(
      target.squareMeters + fround(weight * squareMeters),
    );
    target.fluctuation = fround(
      target.fluctuation + fround(weight * fluctuation) / FLUCTUATION_STEPS,
    );
  }
}
