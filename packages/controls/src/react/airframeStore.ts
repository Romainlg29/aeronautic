import {
  createEffectStore,
  type EffectStoreHook,
  type EffectStoreState,
} from "@aeronautic/core/react";
import type { Airframe } from "../Airframe";
import type { AirframeEngine } from "../AirframeEngine";

const createActions = (airframe: Airframe) => ({
  /** Hold one part by hand, or give it back to its drive with null */
  set: (name: string, value: number | null) => airframe.set(name, value),

  /** Hold every part of a group or a kind, as a share of its travel */
  setGroup: (group: string, share: number | null) =>
    airframe.setGroup(group, share),

  /** Scrub a clip by hand, or give it back with null */
  setClip: (name: string, share: number | null, rate?: number) =>
    airframe.setClip(name, share, rate),
});

/** What `useAirframe` selects from: its actions, and `instance`. */
export type AirframeStoreState = EffectStoreState<
  Airframe,
  ReturnType<typeof createActions>
>;

const store = createEffectStore({
  name: "airframe",
  component: "Airframe",
  hook: "useAirframe",
  actions: createActions,
});

/** @internal */
export const AirframeStoreProvider = store.Provider;

/** @internal */
export const useParentAirframe = store.useParent;

/**
 * The `<Airframe>` this is in, its model rigged: the class itself, or what a
 * selector picks from its actions.
 * @returns The class, or the selection
 * @example
 * ```tsx
 * import { useAirframe } from "@aeronautic/controls/react";
 *
 * export const Canopy = () => {
 *   const set = useAirframe((airframe) => airframe.set);
 *
 *   return <mesh onClick={() => set("CTRL_Canopy", 40)} />;
 * };
 * ```
 */
export const useAirframe: EffectStoreHook<Airframe, AirframeStoreState> =
  store.useEffectStore;

const engineStore = createEffectStore<AirframeEngine>({
  name: "engine",
  component: "AirframeEngine",
  hook: "useAirframeEngine",
});

/** @internal */
export const AirframeEngineStoreProvider = engineStore.Provider;

/**
 * The `<AirframeEngine>` this is in: its exhaust, its throttle and where its
 * nozzle points.
 * @returns The class, or what a selector picks from it
 * @example
 * ```tsx
 * import { useAirframeEngine } from "@aeronautic/controls/react";
 *
 * export const useNozzlePitch = () => useAirframeEngine().pitchDegrees;
 * ```
 */
export const useAirframeEngine: EffectStoreHook<
  AirframeEngine,
  EffectStoreState<AirframeEngine>
> = engineStore.useEffectStore;
