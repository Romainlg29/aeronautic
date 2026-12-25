import {
  createEffectStore,
  type EffectStoreHook,
  type EffectStoreState,
} from "@aeronautic/core/react";
import type { Damage } from "../trail/Damage";

const createActions = (damage: Damage) => ({
  /** Take all the smoke out of the air */
  clear: () => damage.clear(),
});

/** What `useDamage` selects from: the state, the actions, `instance`. */
export type DamageStoreState = EffectStoreState<
  Damage,
  ReturnType<typeof createActions>
>;

const store = createEffectStore({
  name: "damage",
  component: "Damage",
  hook: "useDamage",
  actions: createActions,
});

/** @internal */
export const DamageStoreProvider = store.Provider;

/** @internal */
export const useParentDamage = store.useParent;

/**
 * The `<Damage>` this is in: the class itself, which never renders again, or
 * what a selector picks from its state and actions.
 * @returns The class, or the selection
 * @example
 * ```tsx
 * import { useDamage } from "@aeronautic/damage/react";
 *
 * export const Warning = () => {
 *   const isHit = useDamage((state) => state.points > 0);
 *
 *   return <pointLight color="red" intensity={isHit ? 5 : 0} />;
 * };
 * ```
 */
export const useDamage: EffectStoreHook<Damage, DamageStoreState> =
  store.useEffectStore;
