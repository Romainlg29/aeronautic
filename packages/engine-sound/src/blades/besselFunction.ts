/**
 * Bessel's function of the first kind, of a whole order, by its series. Good
 * for an argument no larger than about its order, as under a sonic tip.
 * @param order The order
 * @param argument The argument
 * @returns J
 * @hot
 * @internal
 */
export const besselFunction = (order: number, argument: number): number => {
  const half = argument / 2;
  let term = 1;

  for (let factor = 1; factor <= order; factor++) term *= half / factor;

  let sum = term;

  for (let step = 1; step < 60; step++) {
    term *= -(half * half) / (step * (order + step));
    sum += term;

    if (Math.abs(term) < 1e-9 * Math.abs(sum)) break;
  }

  return sum;
};
