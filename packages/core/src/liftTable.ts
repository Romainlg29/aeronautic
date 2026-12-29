/**
 * What an aircraft lifts, worked out ahead of time by the `flight-capture`
 * command: `capturedLift` in `@aeronautic/flight-model` reads one from its file.
 */
export type LiftTable = {
  /** What it was worked out at, both growing */
  machs: ArrayLike<number>;
  anglesOfAttackRadians: ArrayLike<number>;

  /**
   * The lift over the dynamic pressure: every angle of a Mach number, then the
   * next's
   */
  liftSquareMeters: ArrayLike<number>;
};

/**
 * Where a value is along numbers that grow, in steps. Past an end, the end.
 * @param axis The numbers
 * @param value The value
 * @returns Its step, and how far it is to the next as the fraction
 * @hot
 * @internal
 */
export const placeOn = (axis: ArrayLike<number>, value: number): number => {
  const last = axis.length - 1;
  let step = 0;

  if (!(value > axis[0])) return 0;
  if (value >= axis[last]) return last;

  while (axis[step + 1] <= value) step++;

  return step + (value - axis[step]) / (axis[step + 1] - axis[step]);
};

/**
 * The lift at an angle of attack and a Mach number.
 * @param table What was captured
 * @param angleOfAttackRadians The angle
 * @param mach The Mach number
 * @returns The lift over the dynamic pressure, m²
 * @hot
 * @internal
 */
export const readLift = (
  { machs, anglesOfAttackRadians, liftSquareMeters }: LiftTable,
  angleOfAttackRadians: number,
  mach: number,
): number => {
  const angles = anglesOfAttackRadians.length;
  const angle = placeOn(anglesOfAttackRadians, angleOfAttackRadians);
  const row = placeOn(machs, mach);
  const low = Math.floor(angle);
  const high = Math.min(low + 1, angles - 1);
  const slow = Math.floor(row) * angles;
  const fast = Math.min(Math.floor(row) + 1, machs.length - 1) * angles;
  const share = angle - low;
  const slower =
    liftSquareMeters[slow + low] * (1 - share) +
    liftSquareMeters[slow + high] * share;
  const faster =
    liftSquareMeters[fast + low] * (1 - share) +
    liftSquareMeters[fast + high] * share;

  return slower + (faster - slower) * (row - Math.floor(row));
};
