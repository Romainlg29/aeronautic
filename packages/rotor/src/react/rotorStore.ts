import {
  createEffectStore,
  type EffectStoreHook,
  type EffectStoreState,
} from "@aeronautic/core/react";
import type { Rotor } from "../Rotor";

const createActions = (rotor: Rotor) => ({
  /** Take the dust or the spray out of the air, as after a jump */
  clear: () => rotor.clear(),
});

/** What `useRotor` selects from: the state, the actions, `instance`. */
export type RotorStoreState = EffectStoreState<
  Rotor,
  ReturnType<typeof createActions>
>;

const store = createEffectStore({
  name: "rotor",
  component: "Rotor",
  hook: "useRotor",
  actions: createActions,
});

/** @internal */
export const RotorStoreProvider = store.Provider;

/** @internal */
export const useParentRotor = store.useParent;

/**
 * The `<Rotor>` this is in: the class itself, which never renders again, or
 * what a selector picks from its state and actions.
 * @returns The class, or the selection
 * @example
 * ```tsx
 * import { useRotor } from "@aeronautic/rotor/react";
 *
 * export const BrownoutWarning = () => {
 *   const isLifting = useRotor((state) => state.liftedKilogramsPerSecond > 1);
 *
 *   return (
 *     <mesh visible={isLifting}>
 *       <boxGeometry />
 *     </mesh>
 *   );
 * };
 * ```
 */
export const useRotor: EffectStoreHook<Rotor, RotorStoreState> =
  store.useEffectStore;
