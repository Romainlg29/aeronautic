import { TRAIL_MIN_AGE_SECONDS } from "./trailAges";

/** At a few percent of its age apart, the width barely changes */
const SIZE = 128;

/**
 * The plume's width along the trail, for how far apart its puffs are left:
 * worked out at ages evenly in ln(1 + t / t₀) and read between them.
 * @internal
 */
export class WidthTable {
  protected readonly widths = new Float64Array(SIZE);
  protected oldestSeconds = TRAIL_MIN_AGE_SECONDS * 2;

  /**
   * Work the widths out again.
   * @param lengthSeconds The trail's length
   * @param sigmaMeters The plume's width at an age
   */
  fill(lengthSeconds: number, sigmaMeters: (ageSeconds: number) => number) {
    this.oldestSeconds = Math.max(lengthSeconds, TRAIL_MIN_AGE_SECONDS * 2);

    const span = Math.log1p(this.oldestSeconds / TRAIL_MIN_AGE_SECONDS);

    for (let index = 0; index < SIZE; index++) {
      this.widths[index] = sigmaMeters(
        TRAIL_MIN_AGE_SECONDS * Math.expm1((span * index) / (SIZE - 1)),
      );
    }
  }

  /** The width at an age, metres. */
  readonly at = (ageSeconds: number): number => {
    const { widths } = this;
    const span = Math.log1p(this.oldestSeconds / TRAIL_MIN_AGE_SECONDS);
    const place =
      (Math.log1p(Math.max(ageSeconds, 0) / TRAIL_MIN_AGE_SECONDS) / span) *
      (SIZE - 1);
    const low = Math.min(Math.max(Math.floor(place), 0), SIZE - 2);
    const share = Math.min(Math.max(place - low, 0), 1);

    return widths[low] + (widths[low + 1] - widths[low]) * share;
  };
}
