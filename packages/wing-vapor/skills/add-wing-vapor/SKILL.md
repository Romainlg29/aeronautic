---
name: add-wing-vapor
description: >
  Use when an aircraft in three.js or React Three Fiber should pull vapor off its wings: condensation over the wing in a
  hard turn, wingtip vortex trails, leading-edge vortices, the vapor cone (Prandtl-Glauert, "sonic boom cloud") near Mach
  1; the spray a low pass lifts off the sea; when it must fit the shape of a loaded model; or when the vapor never shows, or always does.
metadata:
  purpose: "Documents @aeronautic/wing-vapor: <WingVapor> and its parts, measuring the airframe from a model, the flight and the day that decide when air fogs, baking a capture, and the vanilla class."
  type: framework
  framework: "react"
  library: "@aeronautic/wing-vapor"
  library_version: "1.0.0-beta.2"
sources:
  - "Romainlg29/aeronautic:packages/wing-vapor/src/WingVapor.ts"
  - "Romainlg29/aeronautic:packages/wing-vapor/src/wingVaporOptions.ts"
  - "Romainlg29/aeronautic:packages/wing-vapor/src/measure.ts"
  - "Romainlg29/aeronautic:packages/core/src/wing/measureAirframe.ts"
  - "Romainlg29/aeronautic:packages/core/src/capture/readCapture.ts"
  - "Romainlg29/aeronautic:packages/wing-vapor/src/liftTable.ts"
  - "Romainlg29/aeronautic:packages/wing-vapor/src/solved/liftSpread.ts"
  - "Romainlg29/aeronautic:packages/wing-vapor/src/spray/SeaSpray.ts"
  - "Romainlg29/aeronautic:packages/wing-vapor/src/spray/seaSprayOptions.ts"
  - "Romainlg29/aeronautic:packages/wing-vapor/src/react/WingVapor.tsx"
  - "Romainlg29/aeronautic:packages/wing-vapor/src/react/WingVaporCapture.tsx"
  - "Romainlg29/aeronautic:packages/wing-vapor/src/react/WingVaporSeaSpray.tsx"
  - "Romainlg29/aeronautic:packages/wing-vapor/src/react/WingVaporParts.tsx"
requires:
  - "@aeronautic/core#share-one-flight"
  - "@aeronautic/core#draw-volumes"
---

# Wing vapor

The wing's pressure field is worked out from its shape and the flight, and fog appears where it cools the air past its
dew point. So the vapor comes and goes by itself: give it the shape, the flight and the day.

## Setup

```sh
pnpm add @aeronautic/wing-vapor@beta @aeronautic/core@beta three@~0.188
```

It needs a `WebGPURenderer` (`gl={webgpuGl()}` from `@aeronautic/core/react`).

```tsx
import {
  WingVapor,
  WingVaporCapture,
  WingVaporDefaults,
} from "@aeronautic/wing-vapor/react";
import type { Mesh, Object3D } from "three";

const airframeOnly = (mesh: Mesh) => !/Gear|Pylon|Missile/.test(mesh.name);

export const Vapor = ({ model }: { model: Object3D }) => (
  <WingVapor
    airspeedMetersPerSecond={170}
    angleOfAttackRadians={0.35}
    altitudeMeters={300}
    relativeHumidity={0.9}
  >
    <WingVaporCapture object={model} filter={airframeOnly} />
    <WingVaporDefaults />
  </WingVapor>
);
```

Put it inside the aircraft's group, beside the model. `<WingVaporCapture>` measures the wing, the body and a canard or
tailplane from six depth views, a few milliseconds a frame until it is done. `<WingVaporDefaults>` draws every phenomenon.

## Core Patterns

### Follow the flight

Inside a `<FlightProvider>` it reads the airspeed, the angles, the altitude and the day itself, over the
props. Outside one, give a `Flight` as `flight` and `set` it each frame, rather than rendering new props.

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
  WingVapor,
  WingVaporCone,
  WingVaporTipVortices,
} from "@aeronautic/wing-vapor/react";

export const TipsAndCone = () => (
  <WingVapor>
    <WingVaporTipVortices />
    <WingVaporCone />
  </WingVapor>
);
```

The others are `<WingVaporLeadingEdgeVortices>`, `<WingVaporSheet>` and `<WingVaporSelfShadow>`. Without children, all are
drawn; with any, a capture included, only those inside. Mounting or unmounting one recompiles the shader.

### Read what the physics made

```tsx
import { useWingVapor } from "@aeronautic/wing-vapor/react";

// A child of <WingVapor>: it renders when what it selects changes
export const LoadFactorLog = () => {
  const load = useWingVapor((vapor) => vapor.flight.loadFactor.toFixed(1));

  console.log(load);

  return null;
};
```

### Load a shape captured ahead of time

Prefer this for a model known ahead of time. In a clone of the aeronautic repository, with Rust and a GPU:

```sh
cargo run --release --bin shape-capture -- jet.glb --play ANIM_Gear_Retract=1 --without 'PYLON_*'
```

It writes `jet.shape`, 2.5 kB. Raise the gear with its clip; leaving its doors out would leave holes in the body.

```tsx
import type { CapturedShape } from "@aeronautic/core";
import {
  WingVapor,
  WingVaporCapture,
  WingVaporDefaults,
} from "@aeronautic/wing-vapor/react";

// Read once, outside of any component:
// const capture = readCapture(await (await fetch("/jet.shape")).arrayBuffer())
export const CapturedVapor = ({ capture }: { capture: CapturedShape }) => (
  <WingVapor relativeHumidity={0.9}>
    <WingVaporCapture measured={capture} />
    <WingVaporDefaults />
  </WingVapor>
);
```

### Lift from a flight capture

The shape alone gives an estimated lift, that of the straight wing that fits it best. If the app also has the `.flight` file that
`flight-capture` writes, give its lift too, and every vortex is as strong as the captured aircraft's:

```tsx
import type { CapturedShape } from "@aeronautic/core";
import { capturedLift, type FlightData } from "@aeronautic/flight-model";
import {
  WingVapor,
  WingVaporCapture,
  WingVaporDefaults,
} from "@aeronautic/wing-vapor/react";
import { useMemo } from "react";

type Props = { shape: CapturedShape; data: FlightData };

export const ExactVapor = ({ shape, data }: Props) => {
  const lift = useMemo(() => capturedLift(data), [data]);

  return (
    <WingVapor relativeHumidity={0.9}>
      <WingVaporCapture measured={shape} lift={lift} />
      <WingVaporDefaults />
    </WingVapor>
  );
};
```

Without React: `new WingVapor({ capture, lift })`, or `vapor.setLift(lift)`.

A file of version 3 also says where along the wing the lift is (`lift.spread`), so the vapor sits where the wing is loaded and the
elevons and flaps move it. They come from the flight's `pitch`, `roll` and `flaps`, or from the props of the same names without
one. If `lift.spread` is null the file is older: run `flight-capture` on the model again. Until then it is estimated.

### Spray off the sea

`<WingVaporSeaSpray>` lifts the water the wing's wake tears off in a low pass, by the shape and the lift above:

```tsx
import {
  WingVapor,
  WingVaporDefaults,
  WingVaporSeaSpray,
} from "@aeronautic/wing-vapor/react";

export const OverTheSea = ({ isOverWater }: { isOverWater: boolean }) => (
  <WingVapor>
    <WingVaporDefaults />
    <WingVaporSeaSpray seaY={0} isOverWater={isOverWater} />
  </WingVapor>
);
```

It does not know land from water: set `isOverWater`. On a globe, give a world-space `sea` plane, changed in place, instead of `seaY`.
Call `clear()` on its ref after moving the aircraft. Level at 1 g and 9 m a fighter lifts nothing: it takes a hard bank with a
wingtip a metre or two off the water. Without React, add `new SeaSpray({ vapor, seaY: 0 }).mesh` to the scene, beside `vapor.mesh`.

### Measure once, in a Node script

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

Give the result to `<WingVaporCapture measured={…} />`.

### Without React

```ts
import { WingVapor } from "@aeronautic/wing-vapor";
import type { Object3D, Scene } from "three";

export const addVapor = (scene: Scene, jet: Object3D) => {
  const vapor = new WingVapor({ object: jet, relativeHumidity: 0.9 });

  vapor.capture(jet);
  scene.add(vapor.mesh);

  return vapor;
};
```

## Common Mistakes

- **No vapor at all.** Read `ref.current.state`: a dry day or a low angle of attack, most often. It is physics, not a switch.
- **A capture, and no vapor.** A child takes the defaults off: put `<WingVaporDefaults />` beside it.
- **No spray.** Too high or too gentle, most often: read `ref.current.state.isLifting`. Or `<WingVaporSeaSpray>` alone inside: it draws no vapor, add `<WingVaporDefaults />`.
- **Vapor off the wing.** The model flies along another axis: give `forward` and `up`. Or stores and gear were measured: use the capture's `filter`.
- **Degrees for the angle of attack.** It is radians: 0.35 is 20°.
- **Changing the humidity every frame.** It rewrites a table: change it when the day or the altitude does.
- **A model not in metres.** The physics is: scale the model to its real size.

## Completion

- Vapor appears in a hard pull in humid air and is gone in level flight.
- `state.flight` gives a load factor and a lift coefficient that make sense for the aircraft.
