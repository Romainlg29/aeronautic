---
name: draw-volumes
description: >
  Use when plumes, wing vapor, contrails or other @aeronautic volumes cost too much GPU time, when they must be drawn at
  half resolution with sharp edges, bloomed or graded with post-processing, or combined with a sky or an atmosphere's
  aerial perspective behind them, in three.js or React Three Fiber on WebGPU.
metadata:
  purpose: "Documents Volumes and createVolumePass: the reduced-resolution, depth-aware pass the raymarched effects share, its output and backdrop nodes, and using it in a render pipeline of your own."
  type: framework
  framework: "react"
  library: "@aeronautic/core"
  library_version: "0.3.0"
sources:
  - "Romainlg29/aeronautic:packages/core/src/volumePass.ts"
  - "Romainlg29/aeronautic:packages/core/src/react/Volumes.tsx"
requires:
  - "@aeronautic/core#share-one-flight"
---

# Volumes at half resolution

The effects raymarch, so they cost per pixel, and they are soft enough to lose little at half the resolution. One pass
draws them all at a share of the frame and lays them back over the scene, weighted by depth so edges stay sharp.

## Setup

```sh
pnpm add @aeronautic/core three@~0.187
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
