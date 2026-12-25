import { Vector3 } from "three";

// How fast something goes when physics steps apart from the frames
// See docs/design/core.md, "A speed from stepped physics"

/** How far back it looks: a dozen steps of a 60 Hz physics */
const WINDOW_SECONDS = 0.2;

/** The most positions kept, and so the closest together they are */
const MOST_SAMPLES = 32;
const CLOSEST_SECONDS = WINDOW_SECONDS / (MOST_SAMPLES - 2);

/** A step of slow physics: it all shows in one frame, however short */
const SLOWEST_STEP_SECONDS = 1 / 30;

/** Seconds, then where it was */
const STRIDE = 4;

/**
 * Reads a velocity off positions that need not move every frame: the slope of
 * the line that fits the last fifth of a second best.
 * @internal
 */
export class SteadyVelocity {
  /** Metres a second. Kept as it was through a cut */
  readonly velocity = new Vector3();

  protected readonly _samples = new Float64Array(MOST_SAMPLES * STRIDE);
  protected readonly _fastestMetersPerSecond: number;
  protected _next = 0;
  protected _count = 0;
  protected _timeSeconds = 0;
  protected readonly _last = new Vector3();

  /**
   * @param fastestMetersPerSecond A jump faster than this is a cut or a moved
   *   origin, not a speed
   */
  constructor(fastestMetersPerSecond: number) {
    this._fastestMetersPerSecond = fastestMetersPerSecond;
  }

  /** Whether it has seen it move or stay for a frame, and so has a velocity */
  get isKnown(): boolean {
    return this._count > 1;
  }

  /** Forget where it was, and how fast it went */
  reset() {
    this._count = 0;
    this.velocity.set(0, 0, 0);
  }

  /**
   * Look at it once a frame.
   * @param position Where it is
   * @param deltaSeconds How long since the last look
   * @returns Its velocity
   * @hot
   */
  read(position: Readonly<Vector3>, deltaSeconds: number): Vector3 {
    // Time stands still: whatever moved it was not flight
    if (this._count > 0 && !(deltaSeconds > 0)) return this.velocity;

    this._timeSeconds += deltaSeconds;

    const isCut =
      this._count > 0 &&
      this._last.distanceTo(position) >
        this._fastestMetersPerSecond *
          Math.max(deltaSeconds, SLOWEST_STEP_SECONDS);

    if (isCut || deltaSeconds > WINDOW_SECONDS) this._count = 0;

    this._last.copy(position);
    this.record(position);

    if (this._count > 1) this.fit(position);

    return this.velocity;
  }

  /**
   * Keep the position, over the newest if that is too close behind.
   * @hot
   */
  protected record({ x, y, z }: Readonly<Vector3>) {
    const samples = this._samples;
    const newest = (this._next + MOST_SAMPLES - 1) % MOST_SAMPLES;
    const older = (this._next + MOST_SAMPLES - 2) % MOST_SAMPLES;
    const isClose =
      this._count > 2 &&
      this._timeSeconds - samples[older * STRIDE] < CLOSEST_SECONDS;
    const slot = isClose ? newest : this._next;
    const at = slot * STRIDE;

    samples[at] = this._timeSeconds;
    samples[at + 1] = x;
    samples[at + 2] = y;
    samples[at + 3] = z;

    if (isClose) return;

    this._next = (this._next + 1) % MOST_SAMPLES;
    this._count = Math.min(this._count + 1, MOST_SAMPLES);
  }

  /**
   * The least squares line through what is in the window, each position taken
   * from the newest: far from the origin the sums would lose it.
   * @hot
   */
  protected fit(position: Readonly<Vector3>) {
    const samples = this._samples;
    let count = 0;
    let time = 0;
    let square = 0;
    let x = 0;
    let y = 0;
    let z = 0;
    let slopeX = 0;
    let slopeY = 0;
    let slopeZ = 0;

    for (let back = 1; back <= this._count; back++) {
      const at = ((this._next + MOST_SAMPLES - back) % MOST_SAMPLES) * STRIDE;
      const age = samples[at] - this._timeSeconds;

      // Two at least, however long the frames are
      if (age < -WINDOW_SECONDS && back > 2) break;

      const alongX = samples[at + 1] - position.x;
      const alongY = samples[at + 2] - position.y;
      const alongZ = samples[at + 3] - position.z;

      count++;
      time += age;
      square += age * age;
      x += alongX;
      y += alongY;
      z += alongZ;
      slopeX += age * alongX;
      slopeY += age * alongY;
      slopeZ += age * alongZ;
    }

    const spread = count * square - time * time;

    if (!(spread > 0)) return;

    this.velocity.set(
      (count * slopeX - time * x) / spread,
      (count * slopeY - time * y) / spread,
      (count * slopeZ - time * z) / spread,
    );
  }
}
