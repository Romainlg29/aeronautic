import {
  createEffectStore,
  type EffectStoreHook,
  type EffectStoreState,
} from "@aeronautic/core/react";
import type { Gunfire } from "../Gunfire";

const createActions = (gunfire: Gunfire) => ({
  /** Hold the trigger */
  start: () => gunfire.start(),

  /** Let the trigger go */
  stop: () => gunfire.stop(),

  /** Fire so many rounds from each muzzle */
  burst: (rounds: number) => gunfire.burst(rounds),

  /** Stop, and take everything out of the air */
  clear: () => gunfire.clear(),
});

/** What `useGunfire` selects from: the state, the actions, `instance`. */
export type GunfireStoreState = EffectStoreState<
  Gunfire,
  ReturnType<typeof createActions>
>;

const store = createEffectStore({
  name: "gunfire",
  component: "Gunfire",
  hook: "useGunfire",
  actions: createActions,
});

/** @internal */
export const GunfireStoreProvider = store.Provider;

/** @internal */
export const useParentGunfire = store.useParent;

/**
 * The `<Gunfire>` this is in: the class itself, which never renders again, or
 * what a selector picks from its state and actions.
 * @returns The class, or the selection
 * @example
 * ```tsx
 * import { useGunfire } from "@aeronautic/gunfire/react";
 *
 * export const Trigger = () => {
 *   const start = useGunfire((state) => state.start);
 *   const stop = useGunfire((state) => state.stop);
 *
 *   return (
 *     <mesh onPointerDown={start} onPointerUp={stop}>
 *       <boxGeometry />
 *     </mesh>
 *   );
 * };
 * ```
 */
export const useGunfire: EffectStoreHook<Gunfire, GunfireStoreState> =
  store.useEffectStore;
