import {
  createEffectStore,
  type EffectStoreHook,
  type EffectStoreState,
} from "@aeronautic/core/react";
import type { AfterburnerBatch } from "../AfterburnerBatch";

const createActions = (batch: AfterburnerBatch) => ({
  /** How many nozzles there are, and how finely each is drawn now */
  stats: () => batch.stats(),
});

/** What `useAfterburnerBatch` selects from: its actions, and `instance`. */
export type AfterburnerBatchStoreState = EffectStoreState<
  AfterburnerBatch,
  ReturnType<typeof createActions>
>;

const store = createEffectStore({
  name: "afterburner-batch",
  component: "AfterburnerBatch",
  hook: "useAfterburnerBatch",
  actions: createActions,
});

/** @internal */
export const AfterburnerBatchStoreProvider = store.Provider;

/** @internal */
export const useProvidedBatch = store.useProvided;

/**
 * The `<AfterburnerBatch>` this is in: the class itself, or what a selector
 * picks from its actions.
 * @returns The class, or the selection
 * @example
 * ```tsx
 * import { useAfterburnerBatch } from "@aeronautic/afterburner/react";
 * import { useFrame } from "@react-three/fiber";
 *
 * export const Overexposed = () => {
 *   const batch = useAfterburnerBatch();
 *
 *   useFrame(() => {
 *     const exposure = 100 + 20 * Math.sin(performance.now() / 1000);
 *
 *     batch.setSettings({ ...batch.settings, exposure });
 *   });
 *
 *   return null;
 * };
 * ```
 */
export const useAfterburnerBatch: EffectStoreHook<
  AfterburnerBatch,
  AfterburnerBatchStoreState
> = store.useEffectStore;
