---
title: Without React
description: "The plain three.js class."
---

`Lights` from `@aeronautic/lights` is what the component wraps. Add its
`group` to the aircraft and its `volumes` to the scene:

```ts
import { Lights } from "@aeronautic/lights";

const lights = new Lights({
  navigationLights: [{ side: "left", at: [-6.8, -0.27, 4.46] }],
  landingLights: [{ at: [0, -1.3, -6.2], lamp: "taxi" }],
  visibilityMeters: 4000,
});

aircraft.add(lights.group);
scene.add(lights.volumes);

// Every frame, or whenever they change
lights.setGear(gear);

// A light can be added, switched and removed at any time
const strobe = lights.addAntiCollisionLight({ at: [0, 1, 3], color: "white" });

strobe.on = false;
strobe.remove();

// When done
lights.dispose();
```

The clock, and everything that follows it, runs once a frame from the first
of its meshes drawn. It needs three's `WebGPURenderer`.

`setSettings` changes what the lights share, and replaces it all: a setting
left out goes back to its default. Spread the others to change one,
`lights.setSettings({ ...lights.settings, exposure })`. `lights.state` says how
many are `lit` and whether the gear is down, and `lights.subscribe` calls you
when either changes.

## A volume pass

With core's `createVolumePass`, give its `backdrop`, and put the volumes in its
scene:

```ts
const lights = new Lights({ ...options, backdrop: pass.backdrop });

pass.scene.add(lights.volumes);
```

The glare is then drawn in `volumes` too, so an atmosphere's sky, drawn
behind the pass, leaves it be. See
[Earthkit's atmosphere](/docs/lights/integrations/earthkit-atmosphere).
