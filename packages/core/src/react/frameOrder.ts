import { useThree } from "@react-three/fiber";

// When a frame callback runs, on React Three Fiber 9 and 10
// See docs/design/core.md

/**
 * What v10's `useFrame` takes in place of a number.
 */
export type FrameOrder = {
  phase: "update" | "render";
  priority: number;
};

/**
 * A v9 frame priority in v10's terms: the lowest still runs first, and a
 * positive one still runs after the rest and takes over rendering.
 * @param priority The priority, as v9's `useFrame` reads it
 * @returns The same order, for v10's `useFrame`
 * @internal
 */
export const frameOrder = (priority: number): FrameOrder => ({
  phase: priority > 0 ? "render" : "update",
  // Subtracted rather than negated, which would make 0 into -0
  priority: 0 - priority,
});

/**
 * A frame priority to hand to `useFrame`, whichever version is installed.
 * @param priority The priority, as v9's `useFrame` reads it
 * @returns The number on v9, the order it stands for on v10
 * @example
 * ```tsx
 * import { useFrameOrder } from "@aeronautic/core/react";
 * import { useFrame } from "@react-three/fiber";
 *
 * export const LateRead = () => {
 *   const order = useFrameOrder(2);
 *
 *   useFrame(() => {}, order as number);
 *
 *   return null;
 * };
 * ```
 */
export const useFrameOrder = (priority: number): number | FrameOrder => {
  // v10 names its renderer `renderer`; v9 only has `gl`
  const isV10 = useThree((state) => "renderer" in state);

  return isV10 ? frameOrder(priority) : priority;
};
