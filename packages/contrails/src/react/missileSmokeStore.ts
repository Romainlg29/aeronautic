import {
  createEffectStore,
  type EffectStoreHook,
  type EffectStoreState,
} from "@aeronautic/core/react";
import type { MissileSmoke } from "../missile/MissileSmoke";

const createActions = (smoke: MissileSmoke) => ({
  /** Put every motor out, and take all the smoke away */
  clear: () => smoke.clear(),
});

/**
 * What `useMissileSmoke` selects from: the state, its actions and `instance`.
 */
export type MissileSmokeStoreState = EffectStoreState<
  MissileSmoke,
  ReturnType<typeof createActions>
>;

const store = createEffectStore({
  name: "missile-smoke",
  component: "MissileSmoke",
  hook: "useMissileSmoke",
  actions: createActions,
});

/** @internal */
export const MissileSmokeStoreProvider = store.Provider;

/** @internal */
export const useParentMissileSmoke = store.useParent;

/**
 * The `<MissileSmoke>` this is in: the class itself, which never renders
 * again, or what a selector picks from its state and actions.
 * @returns The class, or the selection
 * @example
 * ```tsx
 * import { useMissileSmoke } from "@aeronautic/contrails/react";
 *
 * export const LaunchLight = () => {
 *   const isBurning = useMissileSmoke((smoke) => smoke.burning > 0);
 *
 *   return isBurning ? <pointLight color="orange" /> : null;
 * };
 * ```
 */
export const useMissileSmoke: EffectStoreHook<
  MissileSmoke,
  MissileSmokeStoreState
> = store.useEffectStore;
