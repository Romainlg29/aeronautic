import { useThree } from "@react-three/fiber";

// When a frame callback runs, on React Three Fiber 9 and 10
//
// The two read the same number the opposite way: 9 runs the lowest first, 10
// the highest. Here it always means what it means on 9, on both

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
 */
export const frame_order = (priority: number): FrameOrder => ({
  phase: priority > 0 ? "render" : "update",
  // Subtracted rather than negated, which would make 0 into -0
  priority: 0 - priority,
});

/**
 * A frame priority to hand to `useFrame`, whichever version is installed.
 * @param priority The priority, as v9's `useFrame` reads it
 * @returns The number on v9, the order it stands for on v10
 */
export const useFrameOrder = (priority: number): number | FrameOrder => {
  // v10 names its renderer `renderer`; v9 only has `gl`
  const is_v10 = useThree((state) => "renderer" in state);

  return is_v10 ? frame_order(priority) : priority;
};
