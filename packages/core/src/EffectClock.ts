// One clock for every effect, so a game pauses them in one place
// See docs/design/core.md, "One clock"

/**
 * The time every effect runs on. Its `timeScale` is over each effect's own:
 * 0 holds them all where they are, 0.5 plays them at half speed.
 * @example
 * ```tsx
 * import { effectClock } from "@aeronautic/core";
 *
 * export const pause = () => {
 *   effectClock.timeScale = 0;
 * };
 * ```
 */
export class EffectClock {
  /** How fast the effects run, 1 being real time */
  timeScale = 1;
}

/**
 * The clock every effect on the page reads.
 * @example
 * ```tsx
 * import { effectClock } from "@aeronautic/core";
 *
 * effectClock.timeScale = 0.25; // slow motion
 * ```
 */
export const effectClock = /*@__PURE__*/ new EffectClock();

/**
 * How long an effect's frames are, on the shared clock and its own.
 * @internal
 */
export class EffectTimer {
  /** How long the last frame was, scaled */
  deltaSeconds = 0;

  /** Seconds since its first frame, scaled */
  timeSeconds = 0;

  protected _lastMilliseconds = -1;

  /** Whether it has started: `step` was called */
  get isRunning(): boolean {
    return this._lastMilliseconds >= 0;
  }

  /**
   * How long since the last frame, for what happens between two.
   * @param timeScale The effect's own
   * @returns Seconds, scaled: 0 before the first
   */
  since(timeScale: number): number {
    return this.isRunning
      ? ((performance.now() - this._lastMilliseconds) / 1000) *
          timeScale *
          effectClock.timeScale
      : 0;
  }

  /**
   * Go on to now. Call it once a frame.
   * @param timeScale The effect's own
   * @param longestSeconds The most real time a frame counts for
   * @returns How long the frame was: 0 for the first
   * @hot
   */
  step(timeScale: number, longestSeconds = Infinity): number {
    const now = performance.now();
    const elapsed = this.isRunning ? (now - this._lastMilliseconds) / 1000 : 0;

    this._lastMilliseconds = now;
    this.deltaSeconds =
      Math.min(Math.max(elapsed, 0), longestSeconds) *
      timeScale *
      effectClock.timeScale;
    this.timeSeconds += this.deltaSeconds;

    return this.deltaSeconds;
  }
}
