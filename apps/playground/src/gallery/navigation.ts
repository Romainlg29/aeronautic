import { createContext, useContext } from "react";
import type { CatalogEntry } from "./catalog";

export type Navigation = {
  /** The example on screen. */
  current: CatalogEntry;

  /** Opens another in place, with an address of its own. */
  open: (entry: CatalogEntry) => void;
};

export const NavigationContext = createContext<Navigation | null>(null);

/** The gallery's navigation. */
export const useNavigation = (): Navigation => {
  const navigation = useContext(NavigationContext);

  if (!navigation) throw new Error("useNavigation must be used in <Gallery>");

  return navigation;
};
