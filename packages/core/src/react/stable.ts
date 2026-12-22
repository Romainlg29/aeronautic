import { useRef } from "react";

/**
 * Whether two flat objects hold the same values.
 * @param first One
 * @param second The other
 * @returns Whether every key matches
 * @example
 * ```tsx
 * import { shallowEqual } from "@aeronautic/core/react";
 *
 * shallowEqual({ exposure: 1 }, { exposure: 1 }); // true
 * ```
 */
export const shallowEqual = (
  first: object | undefined,
  second: object | undefined,
): boolean => {
  if (first === second) return true;
  if (first === undefined || second === undefined) return false;

  const aKeys = Object.keys(first);

  if (aKeys.length !== Object.keys(second).length) return false;

  return aKeys.every(
    (key) =>
      (first as Record<string, unknown>)[key] ===
      (second as Record<string, unknown>)[key],
  );
};

/**
 * Hold on to a value until one arrives that differs field by field, so an
 * object written inline does not count as a change every render.
 * @param value The value as given this render
 * @returns The same object for as long as its fields hold
 * @example
 * ```tsx
 * import { useShallowStable } from "@aeronautic/core/react";
 * import { useEffect } from "react";
 *
 * export const useLook = (look: { exposure: number }) => {
 *   const stable = useShallowStable(look);
 *
 *   useEffect(() => console.log("changed", stable.exposure), [stable]);
 * };
 * ```
 */
export const useShallowStable = <Value extends object | string | undefined>(
  value: Value,
): Value => {
  const held = useRef(value);

  const same =
    held.current === value ||
    (typeof value === "object" &&
      typeof held.current === "object" &&
      shallowEqual(held.current, value));

  if (!same) {
    held.current = value;
  }

  return held.current;
};
