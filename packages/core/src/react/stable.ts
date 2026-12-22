import { useRef } from "react";

const isPlain = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== "object" || value === null) return false;

  const prototype: unknown = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === Array.prototype;
};

/**
 * Whether two values say the same: numbers and strings by value, plain objects
 * and arrays by what is in them, anything else by identity.
 * @param first One
 * @param second The other
 * @returns Whether they are the same
 * @example
 * ```tsx
 * import { valuesEqual } from "@aeronautic/core/react";
 *
 * valuesEqual({ position: [0, 1, 2] }, { position: [0, 1, 2] }); // true
 * ```
 */
export const valuesEqual = (first: unknown, second: unknown): boolean => {
  if (Object.is(first, second)) return true;
  if (!isPlain(first) || !isPlain(second)) return false;
  if (Array.isArray(first) !== Array.isArray(second)) return false;

  const keys = Object.keys(first);

  return (
    keys.length === Object.keys(second).length &&
    keys.every(
      (key) =>
        Object.hasOwn(second, key) && valuesEqual(first[key], second[key]),
    )
  );
};

/**
 * Hold on to a value until one arrives that says something else, so an object
 * or an array written inline does not count as a change every render.
 * @param value The value as given this render
 * @returns The same value for as long as `valuesEqual` holds
 * @example
 * ```tsx
 * import { useStableValue } from "@aeronautic/core/react";
 * import { useEffect } from "react";
 *
 * export const useAim = (direction: readonly [number, number, number]) => {
 *   const stable = useStableValue(direction);
 *
 *   useEffect(() => console.log("turned", stable), [stable]);
 * };
 * ```
 */
export const useStableValue = <Value>(value: Value): Value => {
  const held = useRef(value);

  if (!valuesEqual(held.current, value)) held.current = value;

  return held.current;
};
