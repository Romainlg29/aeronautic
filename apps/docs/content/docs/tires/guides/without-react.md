---
title: Without React
description: "The plain three.js class."
---

`Tires` from `@aeronautic/tires` is what the component wraps. Add its `group` to
the aircraft:

```ts
import { Tires } from "@aeronautic/tires";

const tires = new Tires({
  tires: [
    { at: [-1.4, -1.8, 2.5], radiusMeters: 0.38 },
    { at: model.getObjectByName("Wheel_R") },
  ],
  waterDepthMeters: 0.003,
});

aircraft.add(tires.group);

// A tire is read every frame, and can be added and removed at any time
const nose = { at: [0, -1.9, -6], loadNewtons: 15_000 };
const remove = tires.addTire(nose);

nose.isOnGround = true;
remove();

// When done
tires.dispose();
```

Everything runs once a frame, when its mesh is drawn. It needs three's
`WebGPURenderer`.

`setSettings` replaces every setting: one left out goes back to its default.
Spread the others to change one, `tires.setSettings({ ...tires.settings,
waterDepthMeters: 0 })`. `tires.state` has `tiresOnGround`, `touchdowns` and
`isHydroplaning`, and `tires.subscribe` calls you when one changes.

## A volume pass

With core's `createVolumePass`, give its `backdrop`, and put the mesh in its
scene:

```ts
const tires = new Tires({ ...options, backdrop: pass.backdrop });

pass.scene.add(tires.mesh);
```
