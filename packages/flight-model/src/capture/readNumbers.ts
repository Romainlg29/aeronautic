import { refuseDamaged } from "./refuse";

/** How finely a table is told, over its greatest number. @internal */
export const STEPS = 32_767;

/**
 * Read floats that follow each other in a file.
 * @param view The file
 * @param at Where the first is
 * @param count How many
 * @returns Them
 * @internal
 */
export const readNumbers = (
  view: DataView,
  at: number,
  count: number,
): Float32Array => {
  const numbers = new Float32Array(count);

  for (let index = 0; index < count; index++) {
    numbers[index] = view.getFloat32(at + index * 4, true);
  }

  if (!numbers.every((value) => Number.isFinite(value))) {
    refuseDamaged();
  }

  return numbers;
};

/**
 * Read a table told in steps of its greatest number.
 * @param view The file
 * @param at Where its first is
 * @param count How many
 * @param greatest The greatest of them
 * @returns Them
 * @internal
 */
export const readSteps = (
  view: DataView,
  at: number,
  count: number,
  greatest: number,
): Float32Array =>
  Float32Array.from(
    { length: count },
    (_unused, index) =>
      (view.getInt16(at + index * 2, true) * greatest) / STEPS,
  );
