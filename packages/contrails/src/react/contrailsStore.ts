import {
  createEffectStore,
  type EffectStoreHook,
  type EffectStoreState,
} from "@aeronautic/core/react";
import type { Contrails } from "../Contrails";

const createActions = (contrails: Contrails) => ({
  /** Forget the path flown, and with it the trails */
  reset: () => contrails.reset(),
});

/** What `useContrails` selects from: the state, its actions and `instance`. */
export type ContrailsStoreState = EffectStoreState<
  Contrails,
  ReturnType<typeof createActions>
>;

const store = createEffectStore({
  name: "contrails",
  component: "Contrails",
  hook: "useContrails",
  actions: createActions,
});

/** @internal */
export const ContrailsStoreProvider = store.Provider;

/** @internal */
export const useParentContrails = store.useParent;

/**
 * The `<Contrails>` this is in: the class itself, which never renders again,
 * or what a selector picks from its state and actions.
 * @returns The class, or the selection
 * @example
 * ```tsx
 * import { useContrails } from "@aeronautic/contrails/react";
 *
 * export const TrailLabel = () => {
 *   const isPersistent = useContrails((contrails) => contrails.persistent);
 *
 *   return isPersistent ? <group name="cirrus" /> : null;
 * };
 * ```
 */
export const useContrails: EffectStoreHook<Contrails, ContrailsStoreState> =
  store.useEffectStore;
