import {
  createEffectStore,
  type EffectStoreHook,
  type EffectStoreState,
} from "@aeronautic/core/react";
import type { Countermeasures } from "../Countermeasures";
import type { Payload } from "../program";

const createActions = (countermeasures: Countermeasures) => ({
  /** Run the program its settings give */
  fire: () => countermeasures.fire(),

  /** Let one cartridge go now, from the next dispenser */
  release: (payload?: Payload) => countermeasures.release(undefined, payload),

  /** Let go nothing more of the programs running */
  stop: () => countermeasures.stop(),

  /** Take everything out of the air */
  clear: () => countermeasures.clear(),
});

/** What `useCountermeasures` selects from: the state, the actions, `instance`. */
export type CountermeasuresStoreState = EffectStoreState<
  Countermeasures,
  ReturnType<typeof createActions>
>;

const store = createEffectStore({
  name: "countermeasures",
  component: "Countermeasures",
  hook: "useCountermeasures",
  actions: createActions,
});

/** @internal */
export const CountermeasuresStoreProvider = store.Provider;

/** @internal */
export const useParentCountermeasures = store.useParent;

/**
 * The `<Countermeasures>` this is in: the class itself, which never renders
 * again, or what a selector picks from its state and actions.
 * @returns The class, or the selection
 * @example
 * ```tsx
 * import { useCountermeasures } from "@aeronautic/countermeasures/react";
 *
 * export const Trigger = () => {
 *   const fire = useCountermeasures((state) => state.fire);
 *
 *   return (
 *     <mesh onClick={() => fire()}>
 *       <boxGeometry />
 *     </mesh>
 *   );
 * };
 * ```
 */
export const useCountermeasures: EffectStoreHook<
  Countermeasures,
  CountermeasuresStoreState
> = store.useEffectStore;
