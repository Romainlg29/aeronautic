/**
 * Where a value is on an axis: the step it is on, and how far along it.
 * @internal
 */
export type AxisPlace = { step: number; share: number };

/**
 * Find a value on numbers that grow. Past either end the end holds.
 * @param axis The numbers, two or more
 * @param value The value
 * @param place Where to write it
 * @hot
 * @internal
 */
export const placeOnAxis = (
  axis: ArrayLike<number>,
  value: number,
  place: AxisPlace,
) => {
  let step = 0;

  while (step < axis.length - 2 && axis[step + 1] <= value) step++;

  const share = (value - axis[step]) / (axis[step + 1] - axis[step]);

  place.step = step;
  place.share = share > 0 ? Math.min(share, 1) : 0;
};
