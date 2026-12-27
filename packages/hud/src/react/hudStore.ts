import {
  createEffectStore,
  type EffectStoreHook,
  type EffectStoreState,
} from "@aeronautic/core/react";
import type { Hud } from "../Hud";

const createActions = (hud: Hud) => ({
  /** Start the most it has pulled over */
  resetPeakLoadFactor: () => hud.resetPeakLoadFactor(),
});

/** What `useHud` selects from: the state, its actions, and `instance`. */
export type HudStoreState = EffectStoreState<
  Hud,
  ReturnType<typeof createActions>
>;

const store = createEffectStore({
  name: "hud",
  component: "Hud",
  hook: "useHud",
  actions: createActions,
});

/** @internal */
export const HudStoreProvider = store.Provider;

/** @internal */
export const useParentHud = store.useParent;

/**
 * The `<Hud>` this is in: the class itself, which never renders again, or what
 * a selector picks from its state and its actions.
 * @returns The class, or the selection
 * @example
 * ```tsx
 * import { useHud } from "@aeronautic/hud/react";
 *
 * export const OverloadLight = () => {
 *   const isOver = useHud((hud) => hud.peakLoadFactor > 9);
 *
 *   return isOver ? <pointLight color="red" /> : null;
 * };
 * ```
 */
export const useHud: EffectStoreHook<Hud, HudStoreState> = store.useEffectStore;
