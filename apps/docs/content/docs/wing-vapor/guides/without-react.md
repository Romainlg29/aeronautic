---
title: Without React
description: "WingVapor, the plain three.js class underneath."
---

`<WingVapor>` is a thin layer over the `WingVapor` class from the package root. Without React, make one,
add its mesh to the scene and point it at the object it follows:

```ts
import { Flight } from "@aeronautic/core";
import { WingVapor } from "@aeronautic/wing-vapor";

const vapor = new WingVapor({
  object: jet, // the model, or any node of it
  frame: { forward: [0, 0, -1], up: [0, 1, 0] },
  spanMeters: 14,
  massKilograms: 20_000,
  altitudeMeters: 300,
  relativeHumidity: 0.9,
  sunDirection: [5, 10, 5],
});

scene.add(vapor.mesh);

// Every frame, a flight it reads as it is drawn
const flight = new Flight({ altitudeMeters: 300, relativeHumidity: 0.9 });

vapor.flight = flight;
flight.set({ airspeedMetersPerSecond: 240, angleOfAttackRadians: 0.2 });
```

The mesh is placed in world space by hand, wherever it is parented, and
updates itself in its `onBeforeRender`: where the aircraft and the camera are
is all it works out per frame. Everything else is worked out when a dial
changes.

`setSettings` replaces every setting: one left out goes back to its default, or
to what was measured. Spread the others to change one,
`vapor.setSettings({ ...vapor.settings, sunIntensity: 2 })`. `setPhenomenon`
switches a phenomenon on or off.

Measure the model from its geometry rather than typing the planform in:

```ts
await vapor.captureAsync(jet, { filter: (mesh) => !/Gear/.test(mesh.name) });
```

A `.flight` file has the lift, and where along the wing it is:

```ts
vapor.setLift(capturedLift(readFlightData(flightFile)));
```

And free it when you are done:

```ts
vapor.dispose();
```

Every method is in the [reference](../../reference/core/).
