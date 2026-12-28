import { effectClock } from "@aeronautic/core";

/**
 * How fast an effect's clock runs against the camera's, whose shutter keeps
 * real time: slowed down, a streak is as short as a high-speed camera's.
 * @param timeScale The effect's own
 * @param last The rate of the frame before, kept while the clock is held: a
 *   pause freezes the picture as it was
 * @returns Seconds of the effect's for one of the camera's
 * @hot
 * @internal
 */
export const filmRate = (timeScale: number, last: number): number => {
  const rate = timeScale * effectClock.timeScale;

  return rate > 0 ? rate : last;
};
