import {
  createEffectStore,
  type EffectStoreHook,
  type EffectStoreState,
} from "@aeronautic/core/react";
import type { Lights } from "../Lights";

/** What `useLights` selects from: the state, and `instance`. */
export type LightsStoreState = EffectStoreState<Lights>;

const store = createEffectStore<Lights>({
  name: "lights",
  component: "Lights",
  hook: "useLights",
});

/** @internal */
export const LightsStoreProvider = store.Provider;

/** @internal */
export const useParentLights = store.useParent;

/**
 * The `<Lights>` this is in: the class itself, which never renders again, or
 * what a selector picks from its state.
 * @returns The class, or the selection
 * @example
 * ```tsx
 * import { useLights } from "@aeronautic/lights/react";
 *
 * export const GroundCrew = () => {
 *   const isGearDown = useLights((lights) => lights.isGearDown);
 *
 *   return isGearDown ? <group name="ground-crew" /> : null;
 * };
 * ```
 */
export const useLights: EffectStoreHook<Lights, LightsStoreState> =
  store.useEffectStore;
