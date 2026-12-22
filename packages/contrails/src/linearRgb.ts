import { Color, type ColorRepresentation } from "three";
import type { ContrailColor } from "./types";

const scratchColor = new Color();

/**
 * A look's colour as linear RGB.
 * @param color Three numbers, or anything three's `Color` takes
 * @returns The three
 * @internal
 */
export const linearRgb = (
  color: ContrailColor,
): readonly [number, number, number] =>
  Array.isArray(color)
    ? (color as readonly [number, number, number])
    : (scratchColor.set(color as ColorRepresentation).toArray() as [
        number,
        number,
        number,
      ]);
