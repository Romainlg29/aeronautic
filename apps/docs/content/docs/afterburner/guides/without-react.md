---
title: Without React
description: "AfterburnerBatch and AfterburnerNozzle, the plain three.js classes underneath."
---

The components are a thin layer over two plain three.js classes. Use them
directly in a vanilla three.js app, or in R3F when you want full control.

## A batch and its nozzles

```ts
import { AfterburnerBatch } from "@aeronautic/afterburner";
import { WebGPURenderer } from "three/webgpu";

const renderer = new WebGPURenderer({ antialias: false });
await renderer.init();

const batch = new AfterburnerBatch({ preset: "rocket-kerolox" });
scene.add(batch.mesh);

const nozzle = batch.add({
  object: engineBell, // any Object3D: it follows its world matrix
  nozzleRadiusMeters: 1.2,
});

nozzle.throttle = 1.05; // the burner part-way in
```

The batch updates itself in its mesh's `onBeforeRender`, once a frame however
many cameras draw it. You don't call anything per frame.

## Placing a nozzle

A nozzle follows its `object`'s world matrix at an optional offset in that
object's frame, or a `matrix` you write yourself:

```ts
// On a mesh, wherever it is, at an offset in its frame
const tail = batch.add({
  object: engineNode,
  offset: { position: [0, 0, -4.2], direction: [0, 0, -1] },
});

tail.setOffset({ position: [0, 0.1, -4.2] });
tail.setDirection([0, -0.1, -1]);

// Follow something else; attach(null) stops following and holds still
tail.attach(otherEngine);
tail.attach(null);

// Or no object at all: write the world matrix
const free = batch.add({ matrix: new Matrix4().makeTranslation(0, 10, 0) });
free.matrix.makeTranslation(0, 12, 0);
```

`worldMatrix(target?)` returns where the nozzle is drawn, offset included.

## Changing the look and the air

```ts
// setSettings replaces them all: spread the last ones to change one
tail.setSettings({ ...tail.settings, exitMach: 1.6 });
tail.setSettings({ sootPerMeter: 2 }, "rocket-kerolox"); // over another preset

batch.setSettings({ ...batch.settings, haze: false, hooks: myHooks });
batch.setQuality("medium");
```

The air is best written on a [`Flight`](../../../core/guides/without-react/),
which the batch reads each frame:

```ts
const flight = new Flight({ altitudeMeters: 9000 });
const batch = new AfterburnerBatch({ preset: "afterburner", flight });

flight.set({ airspeedMetersPerSecond: 250 });
```

## Removing and cleaning up

```ts
tail.remove(); // or batch.remove(tail)
batch.dispose(); // geometry and materials; take batch.mesh out of the scene too
```

## Reading it back

```ts
batch.stats(); // { nozzles, near, mid, far, culled }
batch.nozzles; // every nozzle
batch.settings; // as last given
batch.profile; // the air and the look it shares, resolved
batch.quality; // the resolved quality
tail.settings; // as last given
tail.state; // every setting, resolved
```

The full list is in the [core reference](../../reference/core/).

## Working the physics out yourself

The plume's jet is computed on the CPU too, for gameplay or UI:

```ts
import {
  resolveAfterburnerParams,
  resolveAfterburnerProfile,
} from "@aeronautic/afterburner";
import { atmosphere, jetState } from "@aeronautic/afterburner/physics";

const params = resolveAfterburnerParams({}, "afterburner");
const profile = resolveAfterburnerProfile({ altitudeMeters: 9000 });

atmosphere(profile); // { temperatureKelvin, pressure, density, soundMetersPerSecond, ram }
const jet = jetState(params, 1, profile);
jet.coreLengthMeters; // and velocityMetersPerSecond, shockSpacingMeters, sootFormed…
```
