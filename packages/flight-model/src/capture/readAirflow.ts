import type { AirflowPart, AirflowShape } from "@aeronautic/core";
import { readNumbers } from "./readNumbers";
import { refuseDamaged } from "./refuse";

const PART_BYTES = 16;

const readShape = (
  kind: number,
  [one, two, three]: Float32Array,
): AirflowShape => {
  switch (kind) {
    case 0:
      return {
        kind: "surface",
        areaSquareMeters: one,
        chordMeters: two,
        leanRadians: three,
      };
    case 1:
      return {
        kind: "flaps",
        areaSquareMeters: one,
        chordMeters: two,
        throwRadians: three,
      };
    case 2:
      return { kind: "wheels", count: one, diameterMeters: two };
    case 3:
      return { kind: "leg", lengthMeters: one, wheelMeters: two };
    case 4:
      if (!(three > 0)) refuseDamaged();

      return {
        kind: "opening",
        lengthMeters: one,
        widthMeters: two,
        depthMeters: three,
      };
    default:
      return refuseDamaged();
  }
};

/**
 * Read the section that says what the wind makes noise on.
 * @param view The section, if the file has one
 * @param names The file's additions, in its order
 * @returns What it holds, or null
 * @internal
 */
export const readAirflow = (
  view: DataView | undefined,
  names: readonly string[],
): readonly AirflowPart[] | null => {
  if (!view) return null;
  if (view.byteLength % PART_BYTES !== 0) refuseDamaged();

  return Array.from(
    { length: view.byteLength / PART_BYTES },
    (_unused, index) => {
      const at = index * PART_BYTES;
      const numbers = readNumbers(view, at + 4, 3);
      const shape = readShape(view.getUint16(at, true), numbers);
      const comesWith = view.getUint16(at + 2, true);

      if (!(numbers[0] > 0 && numbers[1] > 0 && numbers[2] >= 0)) {
        refuseDamaged();
      }

      if (comesWith === 0) return shape;

      return { ...shape, with: names[comesWith - 1] ?? refuseDamaged() };
    },
  );
};
