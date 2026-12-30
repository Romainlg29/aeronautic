import { createRoot } from "@react-three/fiber";
import { act, type ReactNode } from "react";
import { WebGPURenderer } from "three/webgpu";
import { vi } from "vitest";
import type { EngineSoundHandle } from "../../src/react";

/** A React Three Fiber root on a canvas that draws nothing. */
const createTestRoot = async () => {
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

/** Draw an `<EngineSound>` with a root of its own. */
export const render = async (
  create: (sound: { current: EngineSoundHandle | null }) => ReactNode,
) => {
  const root = await createTestRoot();
  const sound: { current: EngineSoundHandle | null } = { current: null };

  await act(async () => {
    root.render(create(sound));
    await Promise.resolve();
  });

  return {
    sound: sound.current!,
    again: (next: ReactNode) =>
      act(async () => {
        root.render(next);
        await Promise.resolve();
      }),
    unmount: () =>
      act(async () => {
        root.unmount();
        await Promise.resolve();
      }),
  };
};
