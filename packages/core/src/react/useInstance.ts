import {
  useLayoutEffect,
  useReducer,
  useRef,
  type DependencyList,
} from "react";

type InstanceSlot<Instance> = {
  instance: Instance;
  dependencies: DependencyList;
  dispose: (instance: Instance) => void;
  /** Set by the effect's cleanup, cleared when React sets the effect up again (StrictMode's simulated remount). */
  disposeRequested: boolean;
  disposed: boolean;
};

const sameDependencies = (
  left: DependencyList,
  right: DependencyList,
): boolean =>
  left.length === right.length &&
  left.every((value, index) => Object.is(value, right[index]));

const disposeIfPossible = (instance: unknown): void => {
  const disposable = instance as { dispose?: () => void } | null;

  if (typeof disposable?.dispose === "function") disposable.dispose();
};

/**
 * Makes a vanilla instance once per mount, there from the first render, and
 * disposes it when the component unmounts or `dependencies` change. `create`
 * runs during render and must only build the object: connect it in an effect.
 * @param create Builds the instance
 * @param dependencies What a new one is made for, when it changes
 * @param dispose Frees it. Defaults to the instance's own `dispose()`
 * @returns The instance
 * @example
 * ```tsx
 * import { useInstance } from "@aeronautic/core/react";
 * import { useThree } from "@react-three/fiber";
 * import { useLayoutEffect } from "react";
 * import { Mesh, SphereGeometry } from "three";
 *
 * export const Beacon = ({ radiusMeters }: { radiusMeters: number }) => {
 *   const scene = useThree((state) => state.scene);
 *   const beacon = useInstance(
 *     () => new Mesh(new SphereGeometry(radiusMeters)),
 *     [radiusMeters],
 *     (mesh) => mesh.geometry.dispose(),
 *   );
 *
 *   useLayoutEffect(() => {
 *     scene.add(beacon);
 *
 *     return () => void scene.remove(beacon);
 *   }, [scene, beacon]);
 *
 *   return null;
 * };
 * ```
 */
export const useInstance = <Instance>(
  create: () => Instance,
  dependencies: DependencyList,
  dispose: (instance: Instance) => void = disposeIfPossible,
): Instance => {
  const slotRef = useRef<InstanceSlot<Instance> | null>(null);
  const [, revive] = useReducer((count: number) => count + 1, 0);

  if (
    slotRef.current === null ||
    !sameDependencies(slotRef.current.dependencies, dependencies)
  ) {
    slotRef.current = {
      instance: create(),
      dependencies,
      dispose,
      disposeRequested: false,
      disposed: false,
    };
  }

  const slot = slotRef.current;

  useLayoutEffect(() => {
    if (slot.disposed) {
      // The subtree came back from being hidden after the instance was disposed: make a new one and render again.
      slotRef.current = null;
      revive();

      return;
    }

    slot.disposeRequested = false;

    return () => {
      slot.disposeRequested = true;
      queueMicrotask(() => {
        if (!slot.disposeRequested || slot.disposed) return;

        slot.disposed = true;
        slot.dispose(slot.instance);
      });
    };
  }, [slot]);

  return slot.instance;
};
