import type { Vector3Like } from "three";
import type { RadarLook } from "./radarLook";

const { abs, fround, max, min, trunc } = Math;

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

const numberOf = (names: readonly string[], name: string, what: string) => {
  const number = names.indexOf(name);

  if (number < 0) {
    throw new Error(
      `@aeronautic/core: this radar cross-section has no ${what} "${name}", only ${names.join(", ")}. Ask for one of them, or capture it with \`radar-capture\`.`,
    );
  }

  return number;
};

/** The frequencies that a radar of one kind works at. */
export type RadarBand = {
  name: string;
  leastGigahertz: number;
  greatestGigahertz: number;
};

/** What `readRadarCrossSection` found in a file. */
export type RadarCrossSectionContents = {
  bands: readonly RadarBand[];
  states: readonly string[];
  side: number;
  isSymmetric: boolean;
  entries: Uint8Array;
};

/**
 * How large an aircraft looks to a radar, from any side. A lookup gives the
 * same bits as the Rust reader, `aeronautic-radar-cross-section`.
 * @example
 * ```ts
 * import type { RadarCrossSection, RadarLook } from "@aeronautic/core";
 * import type { Vector3 } from "three";
 *
 * const look: RadarLook = { squareMeters: 0, fluctuation: 0 };
 *
 * // In a frame: state 0, band 0, and nothing is allocated
 * export const sizeSeen = (jet: RadarCrossSection, toRadar: Vector3) =>
 *   jet.look(0, 0, toRadar, look).squareMeters;
 * ```
 */
export class RadarCrossSection {
  /** The radar bands it was captured in */
  readonly bands: readonly RadarBand[];

  /** The aircraft's states, such as `clean` or `bay open` */
  readonly states: readonly string[];

  /** Entries along each side of a square of directions */
  readonly side: number;

  /** Whether its right side is taken to be as its left */
  readonly isSymmetric: boolean;

  protected readonly bandNames: readonly string[];
  protected readonly entries: Uint8Array;

  constructor(contents: RadarCrossSectionContents) {
    this.bands = contents.bands;
    this.bandNames = contents.bands.map((band) => band.name);
    this.states = contents.states;
    this.side = contents.side;
    this.isSymmetric = contents.isSymmetric;
    this.entries = contents.entries;
  }

  /**
   * The number of a band, for `look`. Ask once and keep it.
   * @param name The band's name, such as `X`
   * @returns Its number. A band that the file does not have throws
   */
  band(name: string): number {
    return numberOf(this.bandNames, name, "band");
  }

  /**
   * The number of a state, for `look`. Ask once and keep it.
   * @param name The state's name, such as `clean`
   * @returns Its number. A state that the file does not have throws
   */
  state(name: string): number {
    return numberOf(this.states, name, "state");
  }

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
    if (!(state in this.states && band in this.bands)) {
      throw new RangeError(
        "@aeronautic/core: no such state or band. Pass the numbers that `state(name)` and `band(name)` give.",
      );
    }

    // Rounded at each step, as the 32-bit floats of the Rust reader are
    // See docs/design/radar-cross-section.md
    const { side } = this;
    const aft = fround(toward.z);
    const up = fround(toward.y);
    const left = -fround(toward.x);
    const scale = fround(1 / fround(fround(abs(aft) + abs(up)) + abs(left)));
    const across = this.stepsTo(fround(fround(aft + up) * scale));
    const down = this.stepsTo(fround(fround(aft - up) * scale));
    const column = min(trunc(across), side - 2);
    const row = min(trunc(down), side - 2);
    const right = fround(across - column);
    const below = fround(down - row);
    const above = fround(1 - below);
    const before = fround(1 - right);
    const squares = this.isSymmetric ? 1 : 2;
    const square = left < 0 && !this.isSymmetric ? 1 : 0;
    const first =
      ((state * this.bands.length + band) * squares + square) * side * side;
    const at = first + row * side + column;

    target.squareMeters = 0;
    target.fluctuation = 0;
    this.blend(target, at, fround(before * above));
    this.blend(target, at + 1, fround(right * above));
    this.blend(target, at + side, fround(before * below));
    this.blend(target, at + side + 1, fround(right * below));

    return target;
  }

  /**
   * How many entries along a square's side a place from -1 to 1 is.
   * @hot
   */
  protected stepsTo(place: number): number {
    const steps = this.side - 1;

    return min(max(fround(fround(fround(place + 1) * 0.5) * steps), 0), steps);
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
