import { useStableValue } from "@aeronautic/core/react";
import { useLayoutEffect, useRef } from "react";
import type { HudSymbol } from "../symbols/symbolTypes";
import { useParentHud } from "./hudStore";

type AnyFunction = (...values: never[]) => unknown;

const isFunction = (value: unknown): value is AnyFunction =>
  typeof value === "function";

/**
 * The options with every function among them held: the same one each render,
 * that calls the latest. They run in the frame, so writing one inline is fine
 * and does not make the symbol again.
 */
const useHeldFunctions = <Options extends object>(
  options: Options,
): Options => {
  const latest = useRef(new Map<string, AnyFunction>());
  const held = useRef(new Map<string, AnyFunction>());

  const entries = Object.entries(options).map(([key, value]) => {
    if (!isFunction(value)) return [key, value] as const;

    latest.current.set(key, value);

    const known =
      held.current.get(key) ??
      ((...values: never[]) => latest.current.get(key)?.(...values));

    held.current.set(key, known);

    return [key, known] as const;
  });

  return Object.fromEntries(entries) as Options;
};

/**
 * Put a symbol on the `<Hud>` round it, and make it again when its options
 * change.
 * @param part The component
 * @param create Makes it. Declare it outside the component
 * @param options What it is made from
 * @internal
 */
export const useSymbol = <Options extends object>(
  part: string,
  create: (options: Options) => HudSymbol,
  options: Options,
) => {
  const hud = useParentHud(part);
  const stable = useStableValue(useHeldFunctions(options));

  useLayoutEffect(() => {
    const mounted = hud.addSymbol(create(stable));

    return () => mounted.remove();
  }, [hud, create, stable]);
};
