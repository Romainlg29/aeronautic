---
title: React
description: "FlightProvider, useFlight, useFlightFrame, useFlightStore, ThrustContext, useThrust, Volumes, VolumePassContext, useVolumePass, useFrameOrder and webgpu_gl."
---

```ts
import {
  FlightProvider,
  ThrustContext,
  useFlight,
  useFlightFrame,
  useFlightStore,
  useThrust,
  useVolumePass,
  VolumePassContext,
  Volumes,
  webgpu_gl,
} from "@aeronautic/core/react";
```

## `<FlightProvider>`

One aircraft's flight, for everything inside it.

| prop        | type                                      | meaning                                                                  |
| ----------- | ----------------------------------------- | ------------------------------------------------------------------------ |
| `flight`    | `Flight`                                  | a flight made elsewhere, to share. Left out, the provider makes one      |
| `initial`   | `Partial<FlightInput>`                    | what the provider's own flight starts with. Read once                    |
| `track`     | `Object3D \| RefObject<Object3D \| null>` | an object to track every frame. Needs the provider inside the `<Canvas>` |
| `forward`   | `[x, y, z]`                               | which way the tracked object flies. `[0, 0, -1]` by default              |
| `up`        | `[x, y, z]`                               | which way is its up. `[0, 1, 0]` by default                              |
| `seaLevelY` | `number`                                  | world height of sea level, for the tracked altitude                      |
| `wind`      | `[x, y, z]`                               | the wind in world space, m/s                                             |
| `worldUp`   | `[x, y, z]`                               | which way is up in the world. `[0, 1, 0]` by default                     |

The tracker runs in a `useFrame` before the ones at the default priority. The
options are read in the frame, so writing them inline is fine.

## `useFlightStore()`

The nearest provider's `Flight`, or null outside one.

## `useFlightFrame(callback, priority = 0)`

Calls `callback(values, delta_s)` every frame inside a provider, without
rendering. The lowest `priority` runs first, and one above 0 takes over
rendering: the order React Three Fiber 9's `useFrame` has, kept on 10, which
reads the same number the other way round.

## `useFrameOrder(priority)`

Turns such a priority into what the installed `useFrame` takes as its second
argument, for a callback of yours that runs in the same order on both.

## `useFlight(selector, options?)`

Selects from the flight's values for the UI, and renders when the selection
changes.

| option  | default     | meaning                                                                     |
| ------- | ----------- | --------------------------------------------------------------------------- |
| `hz`    | none        | at most this many renders a second. The last change in a gap is not dropped |
| `equal` | `Object.is` | whether two selections are the same, so no render                           |

Outside a provider it reads a default flight of its own.

## `webgpu_gl(options?)`

The renderer for a `<Canvas>`: a three.js `WebGPURenderer`, initialised, with
antialiasing off (the effects are drawn after the scene and don't need it).
`options` go to the renderer's constructor, over those:

```tsx
import { webgpu_gl } from "@aeronautic/core/react";

<Canvas gl={webgpu_gl()}>…</Canvas>;
<Canvas gl={webgpu_gl({ trackTimestamp: true })}>…</Canvas>;
```

React Three Fiber 10 refuses `gl` and calls the prop `renderer`:

```tsx
<Canvas renderer={webgpu_gl()}>…</Canvas>
```

It draws with WebGPU by default, so there `renderer={{ antialias: false }}` does
the same without this helper.

## `<Volumes>`

Draws the effects inside at half the frame's resolution, over the scene at its
own. It takes over rendering, so a canvas has one.

| prop              | type                         | meaning                                                                          |
| ----------------- | ---------------------------- | -------------------------------------------------------------------------------- |
| `resolutionScale` | `number`                     | the volumes' resolution against the frame's. `0.5` by default. Changes live      |
| `outputNode`      | `(pass) => Node`             | what the frame becomes, from the pass: bloom, a grade. `pass.output` by default  |
| `backdropNode`    | `({ color, depth }) => Node` | what the opaque scene becomes before the volumes go over it. As drawn by default |

`outputNode` and `backdropNode` are read once: give it another `key` to change
them.

```tsx
<Volumes>
  <Jet />
</Volumes>
```

## `VolumePassContext` and `useVolumePass()`

What `<Volumes>` gives the effects inside, for a `volume_pass` of your own.
`<Afterburner>`,
`<AfterburnerBatch>` and `<WingVapor>` read the nearest; the last two also take
it as a `pass` prop, `null` to opt out. `useVolumePass()` returns it, or null.

```tsx
<VolumePassContext value={split}>{children}</VolumePassContext>
```

See [Volumes at half resolution](../../guides/volumes/).

## `ThrustContext` and `useThrust()`

What an engine gives the effects inside it.

```ts
type Thrust = {
  readonly anchor: Object3D | null;
  readonly throttle: (values: Readonly<FlightValues>) => number;
};
```

`@aeronautic/controls`' `<Engine>` provides one. `useThrust()` reads the
nearest, or null. See [Engines](../../guides/engines/).
