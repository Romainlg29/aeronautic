import { Quaternion, Vector3 } from "three";

// Where the aircraft was, to hear it from where each sound left it
// See docs/design/engine-sound.md

/** The most frames kept, and how far apart: 34 s, or 11 km of sound. */
export const PATH_SAMPLES = 2048;
const SPACING_SECONDS = 1 / 60;

// Seconds, then position, velocity and attitude
const STRIDE = 11;

/** The aircraft at one moment, in still air. */
export type SoundSource = {
  position: Vector3;
  velocity: Vector3;
  attitude: Quaternion;

  /** Which sample it is nearest, for what else was kept beside it */
  slot: number;
};

/** Where the listener is in the still air, and when. */
export type Listening = { position: Vector3; timeSeconds: number };

/**
 * Somewhere to write a source.
 * @returns A new one, at the origin
 * @internal
 */
export const createSoundSource = (): SoundSource => ({
  position: new Vector3(),
  velocity: new Vector3(),
  attitude: new Quaternion(),
  slot: 0,
});

/**
 * The aircraft's path through still air, and when a sound heard now left it.
 *
 * Before the first sample it is taken to have flown on straight, so an
 * aircraft is heard from the first frame.
 * @example
 * ```tsx
 * import { SoundPath } from "@aeronautic/engine-sound/physics";
 * import { Quaternion, Vector3 } from "three";
 *
 * const path = new SoundPath();
 *
 * path.record(0, {
 *   position: new Vector3(0, 100, 0),
 *   velocity: new Vector3(0, 0, -250),
 *   attitude: new Quaternion(),
 *   slot: 0,
 * });
 * ```
 */
export class SoundPath {
  protected readonly _data = new Float64Array(PATH_SAMPLES * STRIDE);
  protected _head = -1;
  protected _count = 0;

  /** Which sample is the newest */
  get slot(): number {
    return this._head;
  }

  /** Forget the path flown */
  reset() {
    this._head = -1;
    this._count = 0;
  }

  /**
   * Keep where the aircraft is now. Frames closer together than a sixtieth
   * of a second share a sample.
   * @param timeSeconds When it is
   * @param source The aircraft
   * @returns The sample it is kept in
   * @hot
   */
  record(timeSeconds: number, source: SoundSource): number {
    const before = this.offset(1);
    const isClose =
      this._count > 1 && timeSeconds - this._data[before] < SPACING_SECONDS;

    if (!isClose) {
      this._head = (this._head + 1) % PATH_SAMPLES;
      this._count = Math.min(this._count + 1, PATH_SAMPLES);
    }

    const at = this._head * STRIDE;

    this._data[at] = timeSeconds;
    source.position.toArray(this._data, at + 1);
    source.velocity.toArray(this._data, at + 4);
    source.attitude.toArray(this._data, at + 7);

    return this._head;
  }

  /**
   * Where the aircraft was when the sound reaching a listener now left it:
   * the latest such moment, and none while it outruns its own sound.
   * @param listener Where the listener is, in still air
   * @param timeSeconds When it is
   * @param soundMetersPerSecond How fast sound runs
   * @param target Where to write the aircraft then
   * @returns How long ago that was, in seconds, or -1 for silence
   * @hot
   */
  hear(
    listener: Vector3,
    timeSeconds: number,
    soundMetersPerSecond: number,
    target: SoundSource,
  ): number {
    // How much further sound has run since each sample than it had to
    let later = 0;

    for (let age = 0; age < this._count; age++) {
      const at = this.offset(age);
      const spare =
        soundMetersPerSecond * (timeSeconds - this._data[at]) -
        this.distance(at, listener);

      if (spare >= 0) {
        const share = age === 0 ? 0 : spare / Math.max(spare - later, 1e-9);

        return this.write(age, share, timeSeconds, target);
      }

      later = spare;
    }

    return this._count > 0
      ? this.hearBefore(listener, timeSeconds, soundMetersPerSecond, target)
      : -1;
  }

  /**
   * Find a shock front that went by the listener between two moments: many of
   * the path's sounds arriving at once, where it closed in at sound's speed.
   * @param before Where the listener was, and when
   * @param now Where the listener is, and when
   * @param soundMetersPerSecond How fast sound runs
   * @param target Where to write the aircraft as it made the front
   * @returns How long before now it made it, in seconds, or -1 for no front
   * @hot
   */
  findFront(
    before: Listening,
    now: Listening,
    soundMetersPerSecond: number,
    target: SoundSource,
  ): number {
    let newer = Infinity;
    let spare = this.spareOf(this.offset(0), now, soundMetersPerSecond);

    // A front is where a sound arrives sooner than those left just before and
    // just after it
    for (let age = 0; age + 1 < this._count; age++) {
      const older = this.spareOf(
        this.offset(age + 1),
        now,
        soundMetersPerSecond,
      );
      const isFirst = spare >= newer && spare > older;

      if (
        isFirst &&
        spare >= 0 &&
        this.spareOf(this.offset(age), before, soundMetersPerSecond) < 0
      ) {
        return this.write(age, 0, now.timeSeconds, target);
      }

      newer = spare;
      spare = older;
    }

    return this._count > 0
      ? this.findFrontBefore(before, now, soundMetersPerSecond, target)
      : -1;
  }

  /** Where a sample is in the data, so many before the newest. @hot */
  protected offset(age: number): number {
    return ((this._head - age + 2 * PATH_SAMPLES) % PATH_SAMPLES) * STRIDE;
  }

  /**
   * How much further a sample's sound has run than it had to, in metres.
   * @hot
   */
  protected spareOf(
    at: number,
    { position, timeSeconds }: Listening,
    soundMetersPerSecond: number,
  ): number {
    return (
      soundMetersPerSecond * (timeSeconds - this._data[at]) -
      this.distance(at, position)
    );
  }

  /** @hot */
  protected distance(at: number, listener: Vector3): number {
    const x = this._data[at + 1] - listener.x;
    const y = this._data[at + 2] - listener.y;
    const z = this._data[at + 3] - listener.z;

    return Math.sqrt(x * x + y * y + z * z);
  }

  /**
   * Write a sample, moved towards the one after it.
   * @hot
   */
  protected write(
    age: number,
    share: number,
    timeSeconds: number,
    target: SoundSource,
  ): number {
    const data = this._data;
    const at = this.offset(age);
    const next = this.offset(Math.max(age - 1, 0));

    target.position.set(
      data[at + 1] + (data[next + 1] - data[at + 1]) * share,
      data[at + 2] + (data[next + 2] - data[at + 2]) * share,
      data[at + 3] + (data[next + 3] - data[at + 3]) * share,
    );
    target.velocity.fromArray(data, at + 4);
    target.attitude.fromArray(data, at + 7);
    target.slot = at / STRIDE;

    return timeSeconds - data[at] - (data[next] - data[at]) * share;
  }

  /**
   * The front made before the oldest sample, flying on straight as it did
   * then.
   * @hot
   */
  protected findFrontBefore(
    before: Listening,
    now: Listening,
    soundMetersPerSecond: number,
    target: SoundSource,
  ): number {
    const oldest = this.offset(this._count - 1);

    this.write(this._count - 1, 0, now.timeSeconds, target);

    const { position, velocity } = target;
    const speed = velocity.length();

    if (speed <= soundMetersPerSecond) return -1;

    // How far on the listener is along the line flown, and how far off it
    const along = (velocity.dot(now.position) - velocity.dot(position)) / speed;
    const off = Math.sqrt(
      Math.max(this.distance(oldest, now.position) ** 2 - along * along, 0),
    );
    const beta = Math.sqrt((speed / soundMetersPerSecond) ** 2 - 1);
    const seconds = (along - off / beta) / speed;

    // A front made between the oldest sample and the next is found here
    if (seconds > SPACING_SECONDS) return -1;

    position.addScaledVector(velocity, seconds);

    const madeSeconds = this._data[oldest] + seconds;
    const hasCome =
      soundMetersPerSecond * (now.timeSeconds - madeSeconds) >=
      position.distanceTo(now.position);
    const hadCome =
      soundMetersPerSecond * (before.timeSeconds - madeSeconds) >=
      position.distanceTo(before.position);

    return hasCome && !hadCome ? now.timeSeconds - madeSeconds : -1;
  }

  /**
   * The same before the oldest sample, flying on straight as it did then.
   * @hot
   */
  protected hearBefore(
    listener: Vector3,
    timeSeconds: number,
    soundMetersPerSecond: number,
    target: SoundSource,
  ): number {
    const oldest = this.offset(this._count - 1);
    const waited = timeSeconds - this._data[oldest];

    this.write(this._count - 1, 0, timeSeconds, target);

    // When r(s) = c (waited - s), a quadratic in the time s since the sample
    const { position, velocity } = target;
    const reach = soundMetersPerSecond * waited;
    const square = velocity.lengthSq() - soundMetersPerSecond ** 2;
    const half =
      velocity.dot(position) -
      velocity.dot(listener) +
      soundMetersPerSecond * reach;
    const rest = this.distance(oldest, listener) ** 2 - reach * reach;
    const root = half * half - square * rest;

    if (root < 0 || Math.abs(square) < 1e-6) return -1;

    const first = (-half - Math.sqrt(root)) / square;
    const second = (-half + Math.sqrt(root)) / square;
    const latest = Math.max(
      first <= 0 ? first : -Infinity,
      second <= 0 ? second : -Infinity,
    );

    if (latest === -Infinity) return -1;

    position.addScaledVector(velocity, latest);

    return waited - latest;
  }
}
