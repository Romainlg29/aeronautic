---
name: add-wing-vapor
description: >
  Use when an aircraft in three.js or React Three Fiber should pull vapor off its wings: condensation over the wing in a
  hard turn, wingtip vortex trails, leading-edge vortices, the vapor cone (Prandtl-Glauert, "sonic boom cloud") near Mach
  1; when it must fit the shape of a loaded model; or when the vapor never shows, or always does.
metadata:
  purpose: "Documents @aeronautic/wing-vapor: <WingVapor> and its parts, measuring the airframe from a model, the flight and the day that decide when air fogs, baking a capture, and the vanilla class."
  type: framework
  framework: "react"
  library: "@aeronautic/wing-vapor"
  library_version: "0.4.0"
sources:
  - "Romainlg29/aeronautic:packages/wing-vapor/src/WingVapor.ts"
  - "Romainlg29/aeronautic:packages/wing-vapor/src/types.ts"
  - "Romainlg29/aeronautic:packages/wing-vapor/src/measure.ts"
  - "Romainlg29/aeronautic:packages/wing-vapor/src/react/WingVapor.tsx"
  - "Romainlg29/aeronautic:packages/wing-vapor/src/react/VaporParts.tsx"
requires:
  - "@aeronautic/core#share-one-flight"
  - "@aeronautic/core#draw-volumes"
---

# Wing vapor

The wing's pressure field is worked out from its shape and the flight, and fog appears where it cools the air past its
dew point. So the vapor comes and goes by itself: give it the shape, the flight and the day.

## Setup

```sh
pnpm add @aeronautic/wing-vapor @aeronautic/core three@~0.187
```

It needs a `WebGPURenderer` (`gl={webgpuGl()}` from `@aeronautic/core/react`).

```tsx
import { WingVapor } from "@aeronautic/wing-vapor/react";
import type { Object3D } from "three";

export const Vapor = ({ model }: { model: Object3D }) => (
  <WingVapor
    capture={model}
    captureFilter={(mesh) => !/Gear|Pylon|Missile/.test(mesh.name)}
    flight={{ airspeedMetersPerSecond: 170, angleOfAttackRadians: 0.35 }}
    air={{ altitudeMeters: 300, relativeHumidity: 0.9 }}
  />
);
```

Put it inside the aircraft's group, beside the model. `capture` measures the wing, the body and a canard or tailplane
from six depth views, a few milliseconds a frame until it is done.

## Core Patterns

### Follow the flight

Inside a `<FlightProvider>` it reads the airspeed, the angles, the altitude and the day itself: drop `flight`. Outside
one, write them through the ref each frame with `updateFlight`, not through props.

### When does it fog?

Everything comes down to the humidity. At 30 % on a warm day nothing fogs. The moister the
air, the gentler the pull that does. The cone shows between about Mach 0.96 and 1.12. A flight model that knows the load factor and not the angle
gets one from `angleOfAttackForLoad`:

```ts
import { moistAir } from "@aeronautic/core";
import { defaultVaporAirframe } from "@aeronautic/wing-vapor";
import { angleOfAttackForLoad } from "@aeronautic/wing-vapor/physics";

const air = moistAir(300, 0.9);

console.log(angleOfAttackForLoad(defaultVaporAirframe(), 6, 170, air));
```

### Only some parts

```tsx
import {
  TipVortices,
  VaporCone,
  WingVapor,
} from "@aeronautic/wing-vapor/react";

export const TipsAndCone = () => (
  <WingVapor>
    <TipVortices />
    <VaporCone />
  </WingVapor>
);
```

The others are `<LeadingEdgeVortices>` and `<WingSheet>`. With no part inside, all four are drawn. Mounting or unmounting
one recompiles the shader.

### Measure once, at build time

```ts
import {
  captureAirframe,
  deserializeCapture,
  serializeCapture,
} from "@aeronautic/wing-vapor";
import type { Object3D } from "three";

// In a build script: it needs no renderer
export const bake = (model: Object3D) =>
  JSON.stringify(serializeCapture(captureAirframe(model)));

export const unbake = (baked: string) => deserializeCapture(JSON.parse(baked));
```

Give the result to `<WingVapor measured={…}>`.

### Without React

```ts
import { WingVapor } from "@aeronautic/wing-vapor";
import type { Object3D, Scene } from "three";

export const addVapor = (scene: Scene, jet: Object3D) => {
  const vapor = new WingVapor({ object: jet, air: { relativeHumidity: 0.9 } });

  vapor.capture(jet);
  scene.add(vapor.mesh);

  return vapor;
};
```

## Common Mistakes

- **No vapor at all.** Read `ref.current.state`: a dry day or a low angle of attack, most often. It is physics, not a switch.
- **Vapor off the wing.** The model flies along another axis: give `forward` and `up`. Or stores and gear were measured: use `captureFilter`.
- **Degrees for the angle of attack.** It is radians: 0.35 is 20°.
- **Changing `air` every frame.** It rewrites a table: change it when the day or the altitude does.
- **A model not in metres.** The physics is: scale the model to its real size.

## Completion

- Vapor appears in a hard pull in humid air and is gone in level flight.
- `state.flight` gives a load factor and a lift coefficient that make sense for the aircraft.
