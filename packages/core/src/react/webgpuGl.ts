import { WebGPURenderer } from "three/webgpu";

/**
 * Options for `webgpuGl`: any `WebGPURenderer` option.
 */
export type WebGPUGLOptions = ConstructorParameters<typeof WebGPURenderer>[0];

/**
 * A renderer for a `<Canvas>` that draws with WebGPU, as the effects need:
 * `<Canvas gl={webgpuGl()}>` on React Three Fiber 9, and
 * `<Canvas renderer={webgpuGl()}>` on 10. Antialiasing is off by default, the plumes
 * and the vapour being soft already; pass `{ antialias: true }` for hard
 * edges elsewhere. Falls back to WebGL 2 where WebGPU is missing, as three's
 * renderer does.
 * @param options The renderer's options, over the canvas's own
 * @returns The renderer's factory
 * @example
 * ```tsx
 * import { webgpuGl } from "@aeronautic/core/react";
 * import { Canvas } from "@react-three/fiber";
 *
 * export const Scene = () => (
 *   <Canvas gl={webgpuGl({ antialias: true })}>
 *     <ambientLight />
 *   </Canvas>
 * );
 * ```
 */
export const webgpuGl =
  (options: WebGPUGLOptions = {}) =>
  async (props: object): Promise<WebGPURenderer> => {
    const renderer = new WebGPURenderer({
      ...(props as WebGPUGLOptions),
      antialias: false,
      ...options,
    });

    await renderer.init();

    return renderer;
  };
