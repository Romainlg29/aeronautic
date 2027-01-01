---
title: Without React
description: "The plain three.js classes."
---

`Explosions` and `Damage` from `@aeronautic/damage` are what the components
wrap:

```ts
import { Damage, Explosions } from "@aeronautic/damage";

const explosions = new Explosions({ radiusMeters: 15 });
const damage = new Damage({ airspeedMetersPerSecond: 200 });

scene.add(explosions.group);
aircraft.add(damage.group);

const engine = damage.addPoint({ at: [0.6, 0, 5], smoke: 0.6 });

// Hit again
engine.update({ smoke: 1, fire: 1 });
explosions.explode({ position: [0, 20, -80] });

// Put out: the smoke it left fades by itself
engine.remove();

// When done
explosions.dispose();
damage.dispose();
```

Nothing has to be called each frame: their clocks run as they are drawn.
`setSettings` replaces every setting, so spread the others to change one:
`damage.setSettings({ ...damage.settings, smokeSeconds: 10 })`. Give
`Damage` a `flight` and it reads the airspeed and the angles from it.

In a volume pass, from core's `createVolumePass`, give its `backdrop` and put
`mesh` in its scene, the group staying where it is:

```ts
const explosions = new Explosions({ backdrop: pass.backdrop });

scene.add(explosions.group);
pass.scene.add(explosions.mesh);
```

An aircraft's [captured shape](../../../core/guides/captured-shapes/) goes in as
`new Damage({ capture })`, or later with `damage.setCapture(capture)`: the smoke
and the flames then [follow its skin](../trailing-damage/#along-the-skin).

`state` says how many explosions are `active`, or how many `points` and
`trails` there are; `subscribe` calls you when it changes.
