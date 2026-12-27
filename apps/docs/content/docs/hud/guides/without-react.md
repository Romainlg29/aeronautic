---
title: Without React
description: "The plain three.js class."
---

`Hud` from `@aeronautic/hud` is what the component wraps. Add its `group` to the
aircraft, at the pilot's eye:

```ts
import { Hud, hudReadout } from "@aeronautic/hud";

const hud = new Hud({ flight, units: "metric" });

hud.group.position.set(0, 1, -3.74);
aircraft.add(hud.group);

// A symbol can be added and removed at any time
const throttle = hud.addSymbol(
  hudReadout({ value: ({ flight }) => flight.throttle, decimals: 2 }),
);

throttle.remove();

// When done
hud.dispose();
```

A symbol with a default's name takes its place. Its style is read every frame, so
keep it to change it:

```ts
const bank = hudBank({ side: "top" });

hud.addSymbol(bank);
bank.brightness = 0.5;
bank.visible = false;
```

It works itself out as it is drawn, once a frame. `symbols` replaces the default
ones, from `defaultHudSymbols()`.

`setSettings` replaces every setting: one left out goes back to its default.
Spread the others to change one,
`hud.setSettings({ ...hud.settings, units: "metric" })`.

## On a globe

`worldUp` and `worldNorth` are the ways up and north where the aircraft is. Set
them again as it flies.

## A volume pass

With core's `createVolumePass`, give its `backdrop`, and put the mesh in its
scene. The group still goes in the aircraft:

```ts
const pass = createVolumePass(scene, camera, { resolutionScale: 1 });
const hud = new Hud({ flight, backdrop: pass.backdrop });

pass.scene.add(hud.mesh);
```
