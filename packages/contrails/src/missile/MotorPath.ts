import type { Vector3 } from "three";

/** What one sample holds: when, where, how fast, what was burnt, the push */
const STRIDE = 7;

/** Closer than this the last sample moves on instead: 90 to a second */
const STEP_SECONDS = 1 / 90;

/** How long the speed takes to follow a position's noisy differences */
const SPEED_RESPONSE_SECONDS = 0.05;

/**
 * A point of a motor's path.
 * @internal
 */
export type PathPoint = {
  x: number;
  y: number;
  z: number;
  speedMetersPerSecond: number;
  kilogramsPerSecond: number;
  thrustNewtons: number;

  /** Which way the path runs back there, of any length */
  backX: number;
  backY: number;
  backZ: number;
};

/**
 * A point to read into.
 * @returns A fresh one
 * @internal
 */
export const createPathPoint = (): PathPoint => ({
  x: 0,
  y: 0,
  z: 0,
  speedMetersPerSecond: 0,
  kilogramsPerSecond: 0,
  thrustNewtons: 0,
  backX: 0,
  backY: 0,
  backZ: 1,
});

/**
 * Where a burning motor has been, by time, in the frame of the air.
 * @internal
 */
export class MotorPath {
  /** How many samples there are */
  count = 0;

  protected _samples = new Float64Array(512 * STRIDE);

  /** The segment last read, walked back from by the next, older read */
  protected _reading = 0;

  /** The clock at the last sample */
  get lastSeconds(): number {
    return this.count > 0 ? this._samples[(this.count - 1) * STRIDE] : 0;
  }

  /**
   * Go on to where the motor is now.
   * @param timeSeconds The clock
   * @param position Where it is
   * @param kilogramsPerSecond What it burns a second
   * @param thrustNewtons Its thrust
   * @hot
   */
  record(
    timeSeconds: number,
    position: Readonly<Vector3>,
    kilogramsPerSecond: number,
    thrustNewtons: number,
  ) {
    const samples = this._samples;
    const isSpaced =
      this.count < 2 ||
      timeSeconds - samples[(this.count - 2) * STRIDE] >= STEP_SECONDS;

    if (isSpaced) this.count++;
    if (this.count * STRIDE > samples.length) this.grow();

    const at = (this.count - 1) * STRIDE;
    const written = this._samples;

    written[at] = timeSeconds;
    written[at + 1] = position.x;
    written[at + 2] = position.y;
    written[at + 3] = position.z;
    written[at + 5] = kilogramsPerSecond;
    written[at + 6] = thrustNewtons;

    if (this.count > 2) {
      this.evenOut(at);
      this.measureSpeed(at - STRIDE);
    }

    this.measureSpeed(at);
  }

  /**
   * Start reading from the youngest end.
   * @hot
   */
  rewind() {
    this._reading = this.count - 1;
  }

  /**
   * Read the path at a time, no later than the last read since `rewind`.
   * @param timeSeconds The time
   * @param target Where to write it
   * @hot
   */
  read(timeSeconds: number, target: PathPoint) {
    const samples = this._samples;

    while (
      this._reading > 1 &&
      samples[(this._reading - 1) * STRIDE] > timeSeconds
    ) {
      this._reading--;
    }

    const to = this._reading * STRIDE;
    const from = to - STRIDE;
    const span = Math.max(samples[to] - samples[from], 1e-9);
    const share = Math.min(
      Math.max((timeSeconds - samples[from]) / span, 0),
      1,
    );

    target.backX = samples[from + 1] - samples[to + 1];
    target.backY = samples[from + 2] - samples[to + 2];
    target.backZ = samples[from + 3] - samples[to + 3];
    target.x = samples[to + 1] + target.backX * (1 - share);
    target.y = samples[to + 2] + target.backY * (1 - share);
    target.z = samples[to + 3] + target.backZ * (1 - share);
    target.speedMetersPerSecond =
      samples[from + 4] + (samples[to + 4] - samples[from + 4]) * share;

    // What it burnt over the segment is its end's: a change is a step
    target.kilogramsPerSecond = samples[to + 5];
    target.thrustNewtons = samples[to + 6];
  }

  /**
   * Time the sample before the last by how far it is between its neighbours. A
   * game's frame length and this clock's part ways in a stutter, and the smoke
   * would bunch up on one side of it and tear on the other.
   * @hot
   */
  protected evenOut(at: number) {
    const samples = this._samples;
    const middle = at - STRIDE;
    const from = middle - STRIDE;
    const before = this.distance(from, middle);
    const both = before + this.distance(middle, at);

    if (both <= 0) return;

    samples[middle] =
      samples[from] + ((samples[at] - samples[from]) * before) / both;
  }

  /** @hot */
  protected distance(from: number, to: number): number {
    const samples = this._samples;
    const x = samples[to + 1] - samples[from + 1];
    const y = samples[to + 2] - samples[from + 2];
    const z = samples[to + 3] - samples[from + 3];

    return Math.sqrt(x * x + y * y + z * z);
  }

  /**
   * How fast it got to a sample from the one before, eased.
   * @hot
   */
  protected measureSpeed(at: number) {
    const samples = this._samples;

    if (this.count < 2) return;

    const from = at - STRIDE;
    const seconds = Math.max(samples[at] - samples[from], 1e-9);
    const speed = this.distance(from, at) / seconds;

    if (from === 0) {
      samples[from + 4] = speed;
      samples[at + 4] = speed;

      return;
    }

    const easing = 1 - Math.exp(-seconds / SPEED_RESPONSE_SECONDS);

    samples[at + 4] = samples[from + 4] + (speed - samples[from + 4]) * easing;
  }

  protected grow() {
    const longer = new Float64Array(this._samples.length * 2);

    longer.set(this._samples);
    this._samples = longer;
  }
}
