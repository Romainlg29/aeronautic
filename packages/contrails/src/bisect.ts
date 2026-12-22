/**
 * Where a condition starts to hold, between where it does not and where it
 * does, halving forty times.
 * @param low Where it does not hold
 * @param high Where it does
 * @param holds The condition: once it holds, it goes on holding
 * @returns The lowest place found to hold it
 * @internal
 */
export const bisect = (
  low: number,
  high: number,
  holds: (value: number) => boolean,
): number => {
  let below = low;
  let above = high;

  for (let step = 0; step < 40; step++) {
    const middle = (below + above) / 2;

    if (holds(middle)) above = middle;
    else below = middle;
  }

  return above;
};
