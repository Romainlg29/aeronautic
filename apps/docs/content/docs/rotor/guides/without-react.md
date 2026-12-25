---
title: Without React
description: "The plain three.js class."
---

`Rotor` from `@aeronautic/rotor` is what the component wraps. Add its `group` to
the aircraft, at the hub:

```ts
import { Rotor } from "@aeronautic/rotor";

const rotor = new Rotor({ massKilograms: 8000, surface: "dust" });

rotor.group.position.set(0, 3.8, 0);
helicopter.add(rotor.group);

// Whenever they change
rotor.setSettings({ ...rotor.settings, surface: "water" });

// One of its effects off
rotor.setEffect("tipVortices", false);

// When done
rotor.dispose();
```

The clock runs once a frame, when any of it is drawn. It needs three's
`WebGPURenderer`. `timeScale` slows or speeds it, and core's
[`effectClock`](../../../core/guides/pausing/) every effect at once.

`setSettings` replaces every setting: one left out goes back to its default, so
spread the others to change some. A `flight` given is read every frame, and
wins for what it holds.

To draw the dust and the vapor in core's `createVolumePass`, give the pass's
`backdrop` and put the two meshes in its scene, the group still in the aircraft:

```ts
const rotor = new Rotor({ backdrop: pass.backdrop });

helicopter.add(rotor.group);
pass.scene.add(rotor.cloud, rotor.vortices);
```

`rotor.state` is what it comes to, and `subscribe` calls you when it changes.
`rotor.clear()` takes the dust out of the air, as after a jump.
