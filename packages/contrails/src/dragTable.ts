import { placeOn, type LiftTable } from "@aeronautic/core";

/**
 * What an aircraft lifts and what that costs it in drag, worked out ahead of
 * time by the `flight-capture` command: `capturedDrag` in
 * `@aeronautic/flight-model` reads one from its file.
 */
export type DragTable = LiftTable & {
  /** The drag over the dynamic pressure, m², in the lift's order */
  dragSquareMeters: ArrayLike<number>;
};

/** Where the table's angles pass zero. */
const levelEntry = (angles: ArrayLike<number>): number => {
  let entry = 0;

  while (entry < angles.length - 1 && angles[entry] < 0) entry++;

  return entry;
};

/**
 * The drag at one Mach number of the table for a lift: from level, the angle
 * is raised or lowered until it lifts that much, or the most it can.
 * @hot
 */
const dragAtMach = (
  { anglesOfAttackRadians, liftSquareMeters, dragSquareMeters }: DragTable,
  mach: number,
  liftArea: number,
): number => {
  const angles = anglesOfAttackRadians.length;
  const first = mach * angles;
  const last = first + angles - 1;
  let entry = first + levelEntry(anglesOfAttackRadians);
  const way = liftArea < liftSquareMeters[entry] ? -1 : 1;
  const wanted = liftArea * way;

  while (entry + way >= first && entry + way <= last) {
    const next = entry + way;
    const from = liftSquareMeters[entry] * way;
    const to = liftSquareMeters[next] * way;

    // Stalled: more angle lifts no more
    if (to <= from) break;

    if (to >= wanted) {
      const share = (wanted - from) / (to - from);

      return (
        dragSquareMeters[entry] +
        (dragSquareMeters[next] - dragSquareMeters[entry]) * share
      );
    }

    entry = next;
  }

  return dragSquareMeters[entry];
};

/**
 * The drag of an aircraft that lifts so much.
 * @param table What was captured
 * @param liftArea Its lift over the dynamic pressure, m²
 * @param mach The Mach number
 * @returns The drag over the dynamic pressure, m². For more than it can lift,
 * the drag of the most it does
 * @hot
 * @internal
 */
export const readDrag = (
  table: DragTable,
  liftArea: number,
  mach: number,
): number => {
  const place = placeOn(table.machs, mach);
  const slow = Math.floor(place);
  const fast = Math.min(slow + 1, table.machs.length - 1);
  const slower = dragAtMach(table, slow, liftArea);

  return slower + (dragAtMach(table, fast, liftArea) - slower) * (place - slow);
};
