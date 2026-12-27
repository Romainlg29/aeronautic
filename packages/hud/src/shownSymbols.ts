import type { Chromaticity } from "@aeronautic/core";
import type { HudSymbol } from "./symbols/symbolTypes";

/**
 * A symbol on a HUD, and its colour once worked out.
 * @internal
 */
export type SymbolEntry = {
  readonly symbol: HudSymbol;
  chromaticity?: Chromaticity;
  rgb?: readonly [number, number, number];
};

/**
 * Leave out the defaults that a symbol put on by hand takes the place of.
 * @param entries Every symbol on the HUD
 * @returns Those to draw, in the same order
 * @internal
 */
export const shownSymbols = (
  entries: readonly SymbolEntry[],
): readonly SymbolEntry[] => {
  const taken = new Set(
    entries
      .filter(
        ({ symbol }) => symbol.isDefault !== true && symbol.name !== undefined,
      )
      .map(({ symbol }) => symbol.name),
  );

  return entries.filter(
    ({ symbol }) => symbol.isDefault !== true || !taken.has(symbol.name),
  );
};
