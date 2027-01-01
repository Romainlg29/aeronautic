---
name: add-engine-plumes
description: >
  Use when a jet, rocket or spaceship in three.js or React Three Fiber needs exhaust: an afterburner or reheat with shock
  diamonds and heat haze, a kerosene, hydrogen or methane rocket plume, a solid booster, a sci-fi plasma drive; many
  engines at once; the plume following a throttle, an altitude or a gimballed nozzle; or changing its shader in TSL.
metadata:
  purpose: "Documents @aeronautic/afterburner: <Afterburner> and <AfterburnerBatch>, the presets, the physical settings, throttles, placing plumes on a model, the vanilla batch class and the TSL hooks."
  type: framework
  framework: "react"
  library: "@aeronautic/afterburner"
  library_version: "1.0.0-beta.2"
sources:
  - "Romainlg29/aeronautic:packages/afterburner/src/AfterburnerBatch.ts"
  - "Romainlg29/aeronautic:packages/afterburner/src/presets.ts"
  - "Romainlg29/aeronautic:packages/afterburner/src/types.ts"
  - "Romainlg29/aeronautic:packages/afterburner/src/afterburnerHooks.ts"
  - "Romainlg29/aeronautic:packages/afterburner/src/light/PlumeLights.ts"
  - "Romainlg29/aeronautic:packages/afterburner/src/react/Afterburner.tsx"
requires:
  - "@aeronautic/core#share-one-flight"
  - "@aeronautic/core#draw-volumes"
---

# Engine plumes

Each plume is raymarched in one instanced draw per batch. It is a jet worked out from physical numbers, not a flame
texture: size, exit speed, pressure and temperature decide its length, its diamonds and its colour.

## Setup

```sh
pnpm add @aeronautic/afterburner@beta @aeronautic/core@beta three@~0.188
```

It needs a `WebGPURenderer` (`gl={webgpuGl()}` from `@aeronautic/core/react`), and a filmic tone map such as
`AgXToneMapping`.

```tsx
import { Afterburner } from "@aeronautic/afterburner/react";

export const Exhaust = () => (
  // On the nozzle's exit plane, 14 m aft of a model flying along -Z
  <Afterburner
    preset="afterburner"
    position={[0, 0, 14]}
    nozzleRadiusMeters={0.55}
  />
);
```

The plume streams along the group's local **+Z**.

## Core Patterns

### Pick a look

`afterburner`, `afterburner-turbulent`, `rocket-kerolox`, `rocket-hydrolox`, `rocket-methalox`, `solid-booster`,
`plasma`. Then change its settings, a prop each and all in SI units: `nozzleRadiusMeters` scales the whole jet, `exitMach` and
`pressureRatio` move the diamonds, `exitTemperatureKelvin` the colour. Length and width are not dials: they follow.

### Put it on a loaded model

```tsx
import { Afterburner } from "@aeronautic/afterburner/react";
import type { Object3D } from "three";

export const OnNozzle = ({ engine }: { engine: Object3D }) => (
  // Position and direction are in the target's frame
  <Afterburner target={engine} position={[0, 0, 0.4]} direction={[0, 0, 1]} />
);
```

Inside `<AirframeEngine>` from `@aeronautic/controls/react` it needs neither: it sits on that engine's exhaust, turns with its
gimbal and runs at its throttle.

### Drive it

Inside a `<FlightProvider>`, the throttle, altitude and airspeed come from the flight. Otherwise give `throttle` (0 to 1
dry, up to 1.1 at full reheat; a jet's burner lights past 1), or write it through the ref each frame:

```tsx
import type { AfterburnerHandle } from "@aeronautic/afterburner/react";
import { Afterburner } from "@aeronautic/afterburner/react";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";

export const Pulsing = () => {
  const engine = useRef<AfterburnerHandle>(null);

  useFrame(() => {
    if (engine.current) {
      engine.current.throttle = 1.05 + 0.05 * Math.sin(performance.now() / 300);
    }
  });

  return <Afterburner ref={engine} />;
};
```

### Many engines, one batch

Nozzles with no batch above them share one made for their scene and preset. Use `<AfterburnerBatch>` to set the
air (`altitudeMeters`, `airspeedMetersPerSecond`), the `exposure`, the `quality` or the shader for all of its children.

### The light it throws

A lit burner lights the aircraft, the ground and the sea round it, by itself: one of three's lights a batch, shared by
engines side by side, its colour and strength worked out from the plume. It reaches materials three's lights reach
(`MeshStandardMaterial`, not `MeshBasicMaterial`). Do not add a `<pointLight>` at the nozzle. `quality={{ lights: 0 }}`
on `<AfterburnerBatch>` turns it off, and more lights reach more aircraft; changing the number recompiles every lit
material, so set it once.

### Without React

```ts
import { AfterburnerBatch } from "@aeronautic/afterburner";
import type { Object3D, Scene } from "three";

export const addBooster = (scene: Scene, bell: Object3D) => {
  const batch = new AfterburnerBatch({ preset: "rocket-kerolox" });
  const nozzle = batch.add({
    object: bell,
    nozzleRadiusMeters: 1.2,
  });

  scene.add(batch.mesh);
  // It replaces every setting: spread the last ones
  batch.setSettings({ ...batch.settings, altitudeMeters: 9000 });

  return nozzle;
};
```

### Change the shader

`hooks` on the batch are TSL functions built into the material: `temperature`, `emission`, `turbulence`, `radiance`,
`outline`. `@aeronautic/afterburner/nodes` exports each piece for a material of your own.

```tsx
import type { AfterburnerHooks } from "@aeronautic/afterburner";
import { Afterburner, AfterburnerBatch } from "@aeronautic/afterburner/react";

// A module constant: a new object recompiles the shader
const HOOKS: AfterburnerHooks = { radiance: (rgb) => rgb.mul(1.2) };

export const Brighter = () => (
  <AfterburnerBatch hooks={HOOKS}>
    <Afterburner />
  </AfterburnerBatch>
);
```

## Common Mistakes

- **A plume streaming forwards or down.** It leaves along +Z: turn the group, or give `direction`.
- **Reheat at throttle 1.** That is military power, dry. The burner lights past it, up to 1.1.
- **Stretching the plume with `scale`.** Scale moves the look too: change `nozzleRadiusMeters`.
- **An altitude per nozzle.** The air is the batch's: use one batch per aircraft at another altitude.
- **`WebGLRenderer`.** It never draws. `WebGPURenderer` falls back to WebGL 2 by itself.
- **Slow when it fills the screen.** Wrap it in `<Volumes>` from `@aeronautic/core/react`.

## Completion

- The plume starts at the nozzle's lip and points aft; diamonds show with the camera abeam.
- `batch.stats()` counts the nozzles drawn, by distance tier.
