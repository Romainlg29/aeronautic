import {
  createEffectStore,
  type EffectStoreHook,
  type EffectStoreState,
} from "@aeronautic/core/react";
import type { WingVapor } from "../WingVapor";

/** What `useWingVapor` selects from: the state, and `instance`. */
export type WingVaporStoreState = EffectStoreState<WingVapor>;

const store = createEffectStore<WingVapor>({
  name: "wing-vapor",
  component: "WingVapor",
  hook: "useWingVapor",
});

/** @internal */
export const WingVaporStoreProvider = store.Provider;

/** @internal */
export const useParentWingVapor = store.useParent;

/**
 * The `<WingVapor>` this is in: the class itself, which never renders again,
 * or what a selector picks from its state.
 * @returns The class, or the selection
 * @example
 * ```tsx
 * import { useWingVapor } from "@aeronautic/wing-vapor/react";
 *
 * export const WhileVisible = () => {
 *   const isVisible = useWingVapor((vapor) => vapor.visible);
 *
 *   return isVisible ? <pointLight intensity={1} /> : null;
 * };
 * ```
 */
export const useWingVapor: EffectStoreHook<WingVapor, WingVaporStoreState> =
  store.useEffectStore;
