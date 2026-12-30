import type { Vector3Like } from "three";

// A square of directions for each state and band
// See docs/design/radar-cross-section.md

const { abs, fround, max, min, trunc } = Math;

/** What the files of `radar-capture` and `infrared-capture` have in common. */
export type SignatureContents<Band> = {
  bands: readonly Band[];
  states: readonly string[];
  side: number;
  isSymmetric: boolean;
  entries: Uint8Array;
};

/**
 * How an aircraft is seen from any side, in each of its states and bands. The
 * four entries about a direction are kept on it until the next is asked for.
 * @internal
 */
export class SignatureSquare<Band extends { name: string }> {
  /** The bands it was captured in */
  readonly bands: readonly Band[];

  /** The aircraft's states, such as `clean` or `bay open` */
  readonly states: readonly string[];

  /** Entries along each side of a square of directions */
  readonly side: number;

  /** Whether its right side is taken to be as its left */
  readonly isSymmetric: boolean;

  protected readonly bandNames: readonly string[];
  protected readonly entries: Uint8Array;

  /** The entry above and before the direction, and what each of the four counts */
  protected corner = 0;
  protected weightAboveBefore = 0.5;
  protected weightAboveAfter = 0.5;
  protected weightBelowBefore = 0.5;
  protected weightBelowAfter = 0.5;

  constructor(contents: SignatureContents<Band>) {
    this.bands = contents.bands;
    this.bandNames = contents.bands.map((band) => band.name);
    this.states = contents.states;
    this.side = contents.side;
    this.isSymmetric = contents.isSymmetric;
    this.entries = contents.entries;
  }

  /**
   * The number of a band, for `look`. Ask once and keep it.
   * @param name The band's name
   * @returns Its number. A band that the file does not have throws
   */
  band(name: string): number {
    return this.numberOf(this.bandNames, name, "band");
  }

  /**
   * The number of a state, for `look`. Ask once and keep it.
   * @param name The state's name, such as `clean`
   * @returns Its number. A state that the file does not have throws
   */
  state(name: string): number {
    return this.numberOf(this.states, name, "state");
  }

  protected numberOf(names: readonly string[], name: string, what: string) {
    const number = names.indexOf(name);

    if (number < 0) {
      throw new Error(
        `@aeronautic/signatures: this file has no ${what} "${name}", only ${names.join(", ")}. Ask for one of them, or capture the model with it.`,
      );
    }

    return number;
  }

  /**
   * Find the four entries about a direction, and what each counts. Rounded at
   * each step, as the 32-bit floats of the Rust readers are.
   * @hot
   */
  protected seek(state: number, band: number, toward: Vector3Like) {
    if (!(state in this.states && band in this.bands)) {
      throw new RangeError(
        "@aeronautic/signatures: no such state or band. Pass the numbers that `state(name)` and `band(name)` give.",
      );
    }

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

    this.corner = first + row * side + column;
    this.weightAboveBefore = fround(before * above);
    this.weightAboveAfter = fround(right * above);
    this.weightBelowBefore = fround(before * below);
    this.weightBelowAfter = fround(right * below);
  }

  /**
   * How many entries along a square's side a place from -1 to 1 is.
   * @hot
   */
  protected stepsTo(place: number): number {
    const steps = this.side - 1;

    return min(max(fround(fround(fround(place + 1) * 0.5) * steps), 0), steps);
  }
}
