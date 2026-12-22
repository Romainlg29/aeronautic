import { createContext, type Context } from "react";

/**
 * A context shared by every copy of the libraries on the page: two bundled
 * copies of one package, or of `@aeronautic/core`, still find each other's
 * providers. Keyed on the global symbol registry.
 * @param name What it holds, unique across the libraries
 * @param fallback What it reads outside a provider
 * @returns The one context of that name
 */
export const shared_context = <T>(name: string, fallback: T): Context<T> => {
  const key = Symbol.for(`@aeronautic/context/${name}`);
  const registry = globalThis as unknown as Record<
    symbol,
    Context<T> | undefined
  >;

  return (registry[key] ??= createContext(fallback));
};
