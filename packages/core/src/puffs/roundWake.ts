/** Tennekes and Lumley's R_T: how freely a round wake's own eddies mix it */
const WAKE_REYNOLDS = 14.1;

/**
 * How wide the wake of something pushed or dragged through the air has spread,
 * as its age to the 1/3.
 * @param pushCubicMetersPerSecond The force on each metre of air it flew
 *   through, times how long it was there, over the air's density
 * @param ageSeconds Seconds since it passed
 * @returns σ, metres
 * @hot
 * @internal
 */
export const roundWakeSigma = (
  pushCubicMetersPerSecond: number,
  ageSeconds: number,
): number =>
  Math.cbrt(
    (3 * Math.max(pushCubicMetersPerSecond, 0) * Math.max(ageSeconds, 0)) /
      (2 * Math.PI * WAKE_REYNOLDS),
  );
