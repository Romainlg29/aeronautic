import {
  createEffectStore,
  type EffectStoreHook,
  type EffectStoreState,
} from "@aeronautic/core/react";
import type { EngineSound } from "../EngineSound";

const createActions = (sound: EngineSound) => ({
  /** Let it play, from a click or a key press */
  resume: () => sound.resume(),

  /** Forget the path flown, for an aircraft put somewhere new */
  reset: () => sound.reset(),
});

/** What `useEngineSound` selects from: the state, its actions and `instance`. */
export type EngineSoundStoreState = EffectStoreState<
  EngineSound,
  ReturnType<typeof createActions>
>;

const store = createEffectStore({
  name: "engine-sound",
  component: "EngineSound",
  hook: "useEngineSound",
  actions: createActions,
});

/** @internal */
export const EngineSoundStoreProvider = store.Provider;

/** @internal */
export const useParentEngineSound = store.useParent;

/**
 * The `<EngineSound>` this is in: the class itself, which never renders again,
 * or what a selector picks from its state and actions.
 * @returns The class, or the selection
 * @example
 * ```tsx
 * import { useEngineSound } from "@aeronautic/engine-sound/react";
 *
 * export const Speaker = () => {
 *   const isPlaying = useEngineSound((sound) => sound.isPlaying);
 *
 *   return isPlaying ? <group name="speaker" /> : null;
 * };
 * ```
 */
export const useEngineSound: EffectStoreHook<
  EngineSound,
  EngineSoundStoreState
> = store.useEffectStore;
