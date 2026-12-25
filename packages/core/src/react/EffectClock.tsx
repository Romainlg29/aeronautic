import { useLayoutEffect, type FC } from "react";
import { effectClock } from "../EffectClock";

/** Props for `<EffectClock>`. */
export type EffectClockProps = {
  /** How fast every effect runs: 0 pauses them, 1 is real time */
  timeScale?: number;
};

/**
 * How fast every effect on the page runs, over each one's own `timeScale`:
 * one place to pause a game, or slow it down. Put it once, anywhere in the
 * tree. Removed, the effects run at real time again.
 * @param props How fast
 * @returns Nothing to draw
 * @example
 * ```tsx
 * import { EffectClock } from "@aeronautic/core/react";
 *
 * export const Clock = ({ isPaused }: { isPaused: boolean }) => (
 *   <EffectClock timeScale={isPaused ? 0 : 1} />
 * );
 * ```
 */
export const EffectClock: FC<EffectClockProps> = ({ timeScale = 1 }) => {
  useLayoutEffect(() => {
    effectClock.timeScale = timeScale;

    return () => {
      effectClock.timeScale = 1;
    };
  }, [timeScale]);

  return null;
};
