---
title: Without React
description: "The plain three.js class."
---

`Countermeasures` from `@aeronautic/countermeasures` is what the component
wraps. Add its `group` to the aircraft:

```ts
import { Countermeasures } from "@aeronautic/countermeasures";

const countermeasures = new Countermeasures({
  dispensers: [{ at: [-1, -0.57, 5] }, { at: [1, -0.57, 5] }],
  airspeedMetersPerSecond: 250,
});

aircraft.add(countermeasures.group);

countermeasures.fire();

// Whenever they change
countermeasures.setSettings({
  ...countermeasures.settings,
  airspeedMetersPerSecond: 180,
  exposure: 1 / 300,
});

// When done
countermeasures.dispose();
```

The clock, and the flares' flight with it, runs once a frame, when their
glare is drawn. It needs three's `WebGPURenderer`. `timeScale` slows or
speeds it.

`setSettings` replaces every setting: one left out goes back to its default, so
spread the others to change some. A `flight` given is read every frame, and
wins for what it holds. `addDispenser` adds a dispenser, and returns what takes
it off.

Under an atmosphere drawn as core's `createVolumePass` backdrop, give the pass's
`backdrop` and put the four meshes in its scene, the group still in the
aircraft:

```ts
const countermeasures = new Countermeasures({ backdrop: pass.backdrop });

aircraft.add(countermeasures.group);
pass.scene.add(
  countermeasures.glare,
  countermeasures.trail,
  countermeasures.smoke,
  countermeasures.clouds,
);
```

They follow the group every frame, and the backdrop's depth hides them
behind the airframe. See [Earthkit's atmosphere](/docs/countermeasures/integrations/earthkit-atmosphere).

`countermeasures.state` counts the flares `burning` and `pending`, the smoke
trails and the chaff clouds; `subscribe` calls you when they change.
`burnTimeSeconds` is how long one burns, and `flares` lists where each is: see
[programs](../programs/#where-the-flares-are).
