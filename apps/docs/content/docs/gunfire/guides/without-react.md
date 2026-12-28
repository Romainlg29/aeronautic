---
title: Without React
description: "The Gunfire class, in plain three.js."
---

`Gunfire` is a plain class. Add its group to the aircraft; it draws and moves
itself as three renders it:

```ts
import { Gunfire } from "@aeronautic/gunfire";

const gunfire = new Gunfire({
  muzzles: [{ at: [1.45, 0.4, -3.2] }],
  airspeedMetersPerSecond: 250,
});

jet.add(gunfire.group);

window.addEventListener("pointerdown", () => gunfire.start());
window.addEventListener("pointerup", () => gunfire.stop());
```

A muzzle's `at` is a position in the group's frame or a node of the model.
`addMuzzle` adds one later, and gives back how to take it off.

`setSettings` replaces every setting, so spread the ones to keep:

```ts
gunfire.setSettings({ ...gunfire.settings, tracerEvery: 3 });
```

`BulletImpacts` is a class of its own, for the scene rather than the aircraft.
`stopTracer` says which tracers hit something:

```ts
import { BulletImpacts } from "@aeronautic/gunfire";

const impacts = new BulletImpacts();

scene.add(impacts.group);

gunfire.stopTracer = (from, to) => {
  if (to.y > 0) return false;

  impacts.hit({ surface: "water", position: [to.x, 0, to.z] });

  return true;
};
```

`flight` takes a `Flight` from `@aeronautic/core`, read every frame.
`subscribe` hears `state` change. `dispose()` frees it all.
