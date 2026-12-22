import { useRef, useSyncExternalStore } from "react";
import { valuesEqual } from "./stable";

/**
 * Select from something that says when it changes: renders when the selection
 * does.
 * @param subscribe Hears the changes. Keep it stable
 * @param select Reads the selection now
 * @param equal Whether two selections are the same, so no render
 * @returns The selection
 * @internal
 */
export const useSelected = <Selected>(
  subscribe: (onChange: () => void) => () => void,
  select: () => Selected,
  equal: (first: Selected, second: Selected) => boolean = valuesEqual,
): Selected => {
  // The last selection is kept, so an equal one is the same value
  const held = useRef<{ value: Selected } | null>(null);

  const snapshot = () => {
    const value = select();

    if (held.current === null || !equal(held.current.value, value)) {
      held.current = { value };
    }

    return held.current.value;
  };

  return useSyncExternalStore(subscribe, snapshot, snapshot);
};
