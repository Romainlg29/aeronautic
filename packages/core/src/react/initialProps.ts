import { useEffect, useRef } from "react";
import { devWarn } from "../dev";
import { valuesEqual } from "./stable";

/**
 * Warn, in development, when a prop read only as the component mounts changes
 * after it.
 * @param component The component
 * @param prop The prop
 * @param value What it is this render
 * @internal
 */
export const useWarnWhenInitialPropChanges = (
  component: string,
  prop: string,
  value: unknown,
) => {
  const mounted = useRef(value);

  useEffect(() => {
    if (valuesEqual(mounted.current, value)) return;

    devWarn(
      `initial:${component}:${prop}`,
      `<${component}>: \`${prop}\` only applies when the component mounts, so this change is ignored. ` +
        `To start from a new value, remount it with a key that changes with the value: <${component} key={…} ${prop}={…} />.`,
    );
  });
};
