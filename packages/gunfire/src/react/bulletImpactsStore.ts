import {
  createEffectStore,
  type EffectStoreHook,
  type EffectStoreState,
} from "@aeronautic/core/react";
import type { BulletImpacts } from "../impacts/BulletImpacts";
import type { BulletHit } from "../impacts/bulletImpactsOptions";

const createActions = (impacts: BulletImpacts) => ({
  /** A round hit something, now */
  hit: (hit: BulletHit) => impacts.hit(hit),

  /** Take everything out of the air */
  clear: () => impacts.clear(),
});

/** What `useBulletImpacts` selects from: the state, the actions, `instance`. */
export type BulletImpactsStoreState = EffectStoreState<
  BulletImpacts,
  ReturnType<typeof createActions>
>;

const store = createEffectStore({
  name: "bulletImpacts",
  component: "BulletImpacts",
  hook: "useBulletImpacts",
  actions: createActions,
});

/** @internal */
export const BulletImpactsStoreProvider = store.Provider;

/**
 * The `<BulletImpacts>` this is in: the class itself, which never renders
 * again, or what a selector picks from its state and actions.
 * @returns The class, or the selection
 * @example
 * ```tsx
 * import { useBulletImpacts } from "@aeronautic/gunfire/react";
 *
 * export const Pond = () => {
 *   const hit = useBulletImpacts((state) => state.hit);
 *
 *   return (
 *     <mesh
 *       onClick={({ point }) =>
 *         hit({ surface: "water", position: point.toArray() })
 *       }
 *     >
 *       <circleGeometry args={[20]} />
 *     </mesh>
 *   );
 * };
 * ```
 */
export const useBulletImpacts: EffectStoreHook<
  BulletImpacts,
  BulletImpactsStoreState
> = store.useEffectStore;
