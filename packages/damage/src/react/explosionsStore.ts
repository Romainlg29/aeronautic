import {
  createEffectStore,
  type EffectStoreHook,
  type EffectStoreState,
} from "@aeronautic/core/react";
import type { Explosions } from "../explosions/Explosions";
import type { Explosion } from "../explosions/explosionsOptions";

const createActions = (explosions: Explosions) => ({
  /** Set one off, now */
  explode: (explosion?: Explosion) => explosions.explode(explosion),

  /** Take every explosion and its smoke away */
  clear: () => explosions.clear(),
});

/** What `useExplosions` selects from: the state, the actions, `instance`. */
export type ExplosionsStoreState = EffectStoreState<
  Explosions,
  ReturnType<typeof createActions>
>;

const store = createEffectStore({
  name: "explosions",
  component: "Explosions",
  hook: "useExplosions",
  actions: createActions,
});

/** @internal */
export const ExplosionsStoreProvider = store.Provider;

/**
 * The `<Explosions>` this is in: the class itself, which never renders again,
 * or what a selector picks from its state and actions.
 * @returns The class, or the selection
 * @example
 * ```tsx
 * import { useExplosions } from "@aeronautic/damage/react";
 *
 * export const Barrel = () => {
 *   const explode = useExplosions((state) => state.explode);
 *
 *   return (
 *     <mesh onClick={(event) => explode({ position: event.point.toArray() })}>
 *       <cylinderGeometry />
 *     </mesh>
 *   );
 * };
 * ```
 */
export const useExplosions: EffectStoreHook<Explosions, ExplosionsStoreState> =
  store.useEffectStore;
