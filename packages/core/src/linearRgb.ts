import { Color, type ColorRepresentation } from "three";

/**
 * A look's colour: linear RGB, or anything three's `Color` takes.
 * @internal
 */
export type LinearColor =
  | readonly [number, number, number]
  | ColorRepresentation;

const scratchColor = new Color();

/**
 * A look's colour as linear RGB.
 * @param color Three numbers, or anything three's `Color` takes
 * @returns The three
 * @internal
 */
export const linearRgb = (
  color: LinearColor,
): readonly [number, number, number] =>
  Array.isArray(color)
    ? (color as readonly [number, number, number])
    : (scratchColor.set(color as ColorRepresentation).toArray() as [
        number,
        number,
        number,
      ]);
