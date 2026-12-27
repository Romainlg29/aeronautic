import type { CameraShake } from "../CameraShake";
import type { JoltVelocity } from "../shake/ShakeMount";
import {
  createEffectStore,
  type EffectStoreHook,
  type EffectStoreState,
} from "./createEffectStore";

const createActions = (shake: CameraShake) => ({
  /** Jolt the airframe: a change of velocity, and how long it takes */
  jolt: (velocityMetersPerSecond: JoltVelocity, durationSeconds?: number) =>
    shake.jolt(velocityMetersPerSecond, durationSeconds),

  /** Still again, as after a cut to another view */
  reset: () => shake.reset(),
});

/** What `useCameraShake` selects from: its actions, and `instance`. */
export type CameraShakeStoreState = EffectStoreState<
  CameraShake,
  ReturnType<typeof createActions>
>;

const store = createEffectStore({
  name: "camera-shake",
  component: "CameraShake",
  hook: "useCameraShake",
  actions: createActions,
});

/** @internal */
export const CameraShakeStoreProvider = store.Provider;

/**
 * The `<CameraShake>` this is in: the class itself, or what a selector picks
 * from its actions.
 * @returns The class, or the selection
 * @example
 * ```tsx
 * import { useCameraShake } from "@aeronautic/core/react";
 *
 * export const Runway = () => {
 *   const jolt = useCameraShake((shake) => shake.jolt);
 *
 *   return (
 *     <mesh onClick={() => jolt([0, 1.5, 0], 0.15)}>
 *       <planeGeometry />
 *     </mesh>
 *   );
 * };
 * ```
 */
export const useCameraShake: EffectStoreHook<
  CameraShake,
  CameraShakeStoreState
> = store.useEffectStore;
