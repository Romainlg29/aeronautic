import {
  createEffectStore,
  type EffectStoreHook,
  type EffectStoreState,
} from "@aeronautic/core/react";
import type { Tires } from "../Tires";

const createActions = (tires: Tires) => ({
  /** Clear the air, after the aircraft was moved somewhere else */
  clear: () => tires.clear(),
});

/** What `useTires` selects from: the state, the actions, `instance`. */
export type TiresStoreState = EffectStoreState<
  Tires,
  ReturnType<typeof createActions>
>;

const store = createEffectStore({
  name: "tires",
  component: "Tires",
  hook: "useTires",
  actions: createActions,
});

/** @internal */
export const TiresStoreProvider = store.Provider;

/** @internal */
export const useParentTires = store.useParent;

/**
 * The `<Tires>` this is in: the class itself, which never renders again, or what
 * a selector picks from its state and actions.
 * @returns The class, or the selection
 * @example
 * ```tsx
 * import { useTires } from "@aeronautic/tires/react";
 * import { useEffect } from "react";
 *
 * export const Chirp = ({ play }: { play: () => void }) => {
 *   const touchdowns = useTires((tires) => tires.touchdowns);
 *
 *   useEffect(() => {
 *     if (touchdowns > 0) play();
 *   }, [touchdowns, play]);
 *
 *   return null;
 * };
 * ```
 */
export const useTires: EffectStoreHook<Tires, TiresStoreState> =
  store.useEffectStore;
