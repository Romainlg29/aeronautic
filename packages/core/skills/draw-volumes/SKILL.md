---
name: draw-volumes
description: >
  Use when plumes, wing vapor, contrails or other @aeronautic volumes cost too much GPU time, when they must be drawn at
  half resolution with sharp edges, bloomed or graded with post-processing, or combined with a sky or an atmosphere's
  aerial perspective behind them, or drawn inside a render pipeline another library owns (earthkit's globe, clouds and
  weather), in three.js or React Three Fiber on WebGPU.
metadata:
  purpose: "Documents Volumes, createVolumePass and createVolumeLayer: the reduced-resolution, depth-aware pass the raymarched effects share, its output and backdrop nodes, and using it in a render pipeline of your own."
  type: framework
  framework: "react"
  library: "@aeronautic/core"
  library_version: "1.0.0-beta.0"
sources:
  - "Romainlg29/aeronautic:packages/core/src/volumePass.ts"
  - "Romainlg29/aeronautic:packages/core/src/volumeLayer.ts"
  - "Romainlg29/aeronautic:packages/core/src/react/Volumes.tsx"
requires:
  - "@aeronautic/core#share-one-flight"
---

# Volumes at half resolution

The effects raymarch, so they cost per pixel, and they are soft enough to lose little at half the resolution. One pass
draws them all at a share of the frame and lays them back over the scene, weighted by depth so edges stay sharp.

## Setup

```sh
pnpm add @aeronautic/core@beta three@~0.188
```

```tsx
import { Volumes } from "@aeronautic/core/react";
import type { ReactNode } from "react";
import { bloom } from "three/addons/tsl/display/BloomNode.js";

export const Frame = ({ children }: { children: ReactNode }) => (
  <Volumes
    initialOutputNode={({ output }) => output.add(bloom(output, 0.3, 0.2, 1))}
  >
    {children}
  </Volumes>
);
```

`<Volumes>` goes inside the `<Canvas>`, round the effects. It draws the frame itself: one per canvas, and no other
render pipeline beside it.

## Core Patterns

### Grade the scene under the volumes

A volume writes no depth, so a sky or an aerial perspective applied to the finished frame is drawn over the plumes. Give
it as `initialBackdropNode` instead: it takes the opaque scene's `color` and `depth`, before the volumes go over it.

```tsx
import { Volumes } from "@aeronautic/core/react";
import type { ReactNode } from "react";

export const Dimmed = ({ children }: { children: ReactNode }) => (
  <Volumes initialBackdropNode={({ color }) => color.mul(0.8)}>
    {children}
  </Volumes>
);
```

### A render pipeline of your own

```ts
import { AfterburnerBatch } from "@aeronautic/afterburner";
import { createVolumePass } from "@aeronautic/core";
import type { Camera, Scene } from "three";
import type { RenderPipeline } from "three/webgpu";

export const drawWithVolumes = (
  pipeline: RenderPipeline,
  scene: Scene,
  camera: Camera,
) => {
  const split = createVolumePass(scene, camera, { resolutionScale: 0.5 });
  const plumes = new AfterburnerBatch({ backdrop: split.backdrop });

  // The volumes go in the pass's scene, not in yours
  split.scene.add(plumes.mesh);
  pipeline.outputNode = split.output;

  return split;
};
```

In React, put the pass in a `<VolumePassContext value={split}>` round the effects.

### Inside a pipeline another library owns

When something else draws the scene (earthkit's `<RenderPipeline>`, with its clouds and rain), draw only the volumes with
`createVolumeLayer`, and put its `composite` among that pipeline's steps: after the haze, the sky and the clouds, before
rain and bloom. Give `composite` the frame so far as a texture. It may be called again whenever the pipeline is rebuilt.

```tsx
import { createVolumeLayer } from "@aeronautic/core";
import { useInstance, VolumePassContext } from "@aeronautic/core/react";
import { useEarth } from "@earthkit/globe/react";
import { useThree } from "@react-three/fiber";
import { type ReactNode, useLayoutEffect } from "react";
import { convertToTexture } from "three/tsl";
import type { TextureNode } from "three/webgpu";

export const EarthVolumes = ({ children }: { children: ReactNode }) => {
  const earth = useEarth();
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const layer = useInstance(
    () => createVolumeLayer(scene, camera),
    [scene, camera],
  );

  useLayoutEffect(
    () =>
      earth.renderPasses.register({
        name: "aeronautic-volumes",
        stage: "radiance",
        // Clouds are at -100, rain at -50
        order: -75,
        build: ({ color, depth, disposeOnRebuild }) => {
          const drawn = convertToTexture(color) as unknown as TextureNode;

          disposeOnRebuild(drawn);

          return layer.composite({
            color: drawn,
            depth: depth as unknown as TextureNode,
          });
        },
      }),
    [earth, layer],
  );

  return <VolumePassContext value={layer}>{children}</VolumePassContext>;
};
```

### Leave one effect out

Each effect takes `pass={null}` to stay in the main scene at full resolution: lights seen from afar are a few pixels
wide, too fine for the reduced target.

## Common Mistakes

- **A second render pipeline beside `<Volumes>`.** The last to draw wins. Put the effects in `initialOutputNode`.
- **Changing `initialOutputNode` between renders.** As every `initial…` prop, it is read once: put what changes in a uniform, or give `<Volumes>` another `key`.
- **Bloom on a scene pass of your own.** It misses the plumes: bloom the `output`.
- **Forgetting `backdrop` in a class.** Without it the effect reads the depth of the pass it is drawn in, and draws over the aircraft.
- **Fogging the frame in post-processing.** The volumes fog themselves from `scene.fog`, each sample at its own depth.

## Completion

- The effects look the same, a little softer, and an edge of the airframe in front of a flame stays sharp.
- `renderer.resolveTimestampsAsync("render")` says less GPU time than before, seen up close.
