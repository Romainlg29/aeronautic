---
title: Volumes at half resolution
description: "Draw every plume and every wing's vapor in one pass at a share of the frame, depth-aware."
---

The afterburner's plumes and the wing's vapor are raymarched: each costs per
pixel it covers, and each is soft enough to lose little at half the
resolution. `createVolumePass` draws them all in a pass of their own, at a share of
the frame, and lays them back over the full-resolution scene.

The opaque scene is drawn first. The volumes are then drawn alone into the
smaller target, reading the scene's depth to stop at what is in front of them
and its colour to see through. Every volume of the aeronautic effects blends
premultiplied, so any number of them share the one target. The upsample is
**weighted by depth**: a low-resolution texel only lends its volume to pixels
whose scene is at about the same depth, so a canopy or a nozzle in front of a
flame keeps its edge.

The marches start at a different depth from pixel to pixel, a dither that turns
bands into fine dots. The upsample averages over three by three texels, which
hold about every start once, so the dots even out: the volumes come out
smoother than drawn at full resolution, and a little softer.

Drawn this way, the [On a model](../../../afterburner/tutorial/on-a-model/) page at
2560×1440, the effects went from 0.59 ms to 0.15 ms of GPU a frame.

## With React

Put `<Volumes>` in the canvas, round the effects. Every `<Afterburner>`,
`<AfterburnerBatch>`, `<WingVapor>` and `<Contrails>` inside draws at half the
resolution:

```tsx
import { Volumes, webgpuGl } from "@aeronautic/core/react";

<Canvas gl={webgpuGl()}>
  <Volumes>
    <Jet />
  </Volumes>
</Canvas>;
```

It draws the frame itself, so a canvas has one `<Volumes>` and no other render
pipeline. To bloom or grade the frame, give it an `initialOutputNode`, which takes the
pass and returns what is drawn:

```tsx
import { bloom } from "three/addons/tsl/display/BloomNode.js";

<Volumes
  initialOutputNode={({ output }) => output.add(bloom(output, 0.3, 0.2, 1))}
>
  <Jet />
</Volumes>;
```

It takes `createVolumePass`'s [options](#options) as props as well.
`resolutionScale` changes live. `initialOutputNode` and `initialBackdropNode` are read once,
so they can be written inline: put what should change in a uniform, or give
`<Volumes>` another `key`.

`<AfterburnerBatch>` and `<WingVapor>` take a `pass` prop too. Left out, it is
the nearest `<Volumes>`'s; give them another pass, or `null` to draw in
the main scene at full resolution. A lone `<Afterburner>` follows it.
`useVolumePass()` reads the nearest one, or null.

Changing the pass an effect draws in rebuilds it.

Anything that walks the scene to set up its meshes, a light rig say, should
walk `useVolumePass().scene` as well: the effects' meshes are there, not in
yours.

### With a pipeline of your own

If something else has to own the render pipeline, make the pass yourself, put
it in a `VolumePassContext` round the effects, and use its `output` in place of
your scene pass:

```tsx
const split = useMemo(() => createVolumePass(scene, camera), [scene, camera]);

pipeline.outputNode = split.output;

<VolumePassContext value={split}>
  <Jet />
</VolumePassContext>;
```

### In a pipeline that draws the scene itself

A globe or an engine often owns its scene pass, and lets a step be put among
its own. `createVolumeLayer` draws only the volumes, and `composite` is that
step: it takes the frame so far, as a texture, and the opaque scene's depth.

```ts
const layer = createVolumeLayer(scene, camera);

// Wherever the pipeline builds its frame, and each time it does
frame = layer.composite({ color: convertToTexture(frame), depth });
```

Put it after the haze and the sky, which would be drawn over the volumes, and
before the bloom. The effects take it as they take a pass: `<VolumePassContext
value={layer}>`, or `layer.scene` and `layer.backdrop`. When the pipeline is
built again, the same backdrop points at the new frame, so no effect is
rebuilt. [A whole earthkit world](/docs/core/integrations/earthkit-world) does
this.

## Options

| option            | default | what it is                                                                     |
| ----------------- | ------- | ------------------------------------------------------------------------------ |
| `resolutionScale` | `0.5`   | The volumes' resolution against the frame's. `0.5` is a quarter of the pixels. |
| `backdropNode`    | none    | What the opaque scene becomes before the volumes go over it. See below.        |

## What it returns

| field        | what it is                                                                        |
| ------------ | --------------------------------------------------------------------------------- |
| `output`     | The scene with the volumes composited, at full resolution. Your pipeline's input. |
| `scene`      | The volumes' own scene. Cleared to transparent black, and fogged as yours is.     |
| `backdrop`   | The opaque scene's `color`, as `backdropNode` made it, and its `depth`.           |
| `scenePass`  | The opaque scene at full resolution, without the volumes.                         |
| `volumePass` | The volumes alone, premultiplied, at the reduced resolution.                      |
| `dispose()`  | Frees what the passes draw to, when you are done with them.                       |

## Without React

Build each effect with the pass's backdrop, and add its mesh to the pass's
scene rather than yours:

```ts
import { createVolumePass } from "@aeronautic/core";
import { AfterburnerBatch } from "@aeronautic/afterburner";
import { WingVapor } from "@aeronautic/wing-vapor";

const split = createVolumePass(scene, camera);

const plumes = new AfterburnerBatch({
  preset: "afterburner",
  backdrop: split.backdrop,
});
const vapor = new WingVapor({ object: jet, backdrop: split.backdrop });

split.scene.add(plumes.mesh, vapor.mesh);

pipeline.outputNode = split.output;
```

## Fog

A volume's light comes from all along its ray, so three's fog, which fogs a
surface at its own depth, cannot fog it. The plumes and the vapor read the
scene's `Fog` or `FogExp2` themselves and fog each sample at its own depth,
in a volume pass or out of one. The pass's scene takes your scene's fog every
frame.

## Grading the scene under the volumes

`backdropNode` takes the opaque scene's colour and depth and returns what
it should become before the volumes are laid over it: an atmosphere's
aerial perspective, say, which also draws the sky wherever nothing was
drawn.

```ts
const split = createVolumePass(scene, camera, {
  backdropNode: atmosphere.createBackdropNode(camera),
});
```

Grading the composited frame instead goes wrong in two ways. A sky drawn
where the depth is clear would be drawn over every plume and every wisp of
vapor in front of it, since they write no depth. And a plume's heat haze
refracts what is behind it, which should be the graded scene, not the raw
one. With `backdropNode` the grade is drawn once a frame to a texture of
its own; the volumes read it as their backdrop and are composited over it.
See [earthkit's atmosphere](/docs/core/integrations/earthkit-atmosphere).

## When not to use it

- Volumes that only cover a few pixels gain little.
- If you already render the whole frame at a reduced resolution, there is
  nothing to win.
- Detail finer than about six pixels of the frame is softened. An aircraft's
  lights are that small from afar: give `<Lights>` `pass={null}`, unless a
  `backdropNode` draws the sky behind them.
