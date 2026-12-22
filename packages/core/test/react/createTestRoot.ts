import { createRoot } from "@react-three/fiber";
import { WebGPURenderer } from "three/webgpu";
import { vi } from "vitest";

/** A React Three Fiber root on a canvas that draws nothing. */
export const createTestRoot = async () => {
  const canvas = {
    style: {},
    addEventListener: () => {},
    removeEventListener: () => {},
  } as unknown as HTMLCanvasElement;
  const renderer = new WebGPURenderer({ canvas });

  vi.spyOn(renderer, "init").mockResolvedValue(renderer);

  const root = createRoot(canvas);

  await root.configure({
    renderer: () => renderer,
    frameloop: "never",
    size: { width: 64, height: 64, top: 0, left: 0 },
  } as never);

  return root;
};
