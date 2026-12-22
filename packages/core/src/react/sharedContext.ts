import { createContext, type Context } from "react";

/**
 * A context shared by every copy of the libraries on the page: two bundled
 * copies of one package, or of `@aeronautic/core`, still find each other's
 * providers. Keyed on the global symbol registry.
 * @param name What it holds, unique across the libraries
 * @param fallback What it reads outside a provider
 * @returns The one context of that name
 * @example
 * ```tsx
 * import { sharedContext } from "@aeronautic/core/react";
 * import { useContext } from "react";
 *
 * const PylonContext = sharedContext<string | null>("pylon", null);
 *
 * export const usePylon = () => useContext(PylonContext);
 * ```
 */
export const sharedContext = <Value>(
  name: string,
  fallback: Value,
): Context<Value> => {
  const key = Symbol.for(`@aeronautic/context/${name}`);
  const registry = globalThis as unknown as Record<
    symbol,
    Context<Value> | undefined
  >;

  return (registry[key] ??= createContext(fallback));
};
