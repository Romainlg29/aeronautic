---
name: light-an-aircraft
description: >
  Use when an aircraft in three.js or React Three Fiber needs its lights: red, green and white navigation (position)
  lights with the right arcs, flashing beacons and strobes, landing and taxi lights with visible beams in haze, glare as
  the eye sees it; or when they look too dim, too bright or blink oddly at a distance.
metadata:
  purpose: "Documents @aeronautic/lights: <Lights> and its NavigationLight, AntiCollisionLight and LandingLight parts, candela and exposure, switching them, haze, what lights the scene, and the vanilla class."
  type: framework
  framework: "react"
  library: "@aeronautic/lights"
  library_version: "1.0.0-beta.0"
sources:
  - "Romainlg29/aeronautic:packages/lights/src/Lights.ts"
  - "Romainlg29/aeronautic:packages/lights/src/types.ts"
  - "Romainlg29/aeronautic:packages/lights/src/react/Lights.tsx"
  - "Romainlg29/aeronautic:packages/lights/src/react/LightParts.tsx"
requires:
  - "@aeronautic/core#share-one-flight"
---

# Aircraft lights

The intensities, arcs and colours are the airworthiness rule's, in candela, drawn as the glare they make in an eye. You
say where the lights are and how bright the scene is.

## Setup

```sh
pnpm add @aeronautic/lights@beta @aeronautic/core@beta three@~0.187
```

It needs a `WebGPURenderer` (`gl={webgpuGl()}` from `@aeronautic/core/react`).

```tsx
import {
  AntiCollisionLight,
  LandingLight,
  Lights,
  NavigationLight,
} from "@aeronautic/lights/react";

export const JetLights = () => (
  <Lights visibilityMeters={4000} gear={1}>
    <NavigationLight side="left" position={[-7, 0, 1]} />
    <NavigationLight side="right" position={[7, 0, 1]} />
    <NavigationLight side="aft" position={[0, 1, 8]} />
    <AntiCollisionLight color="red" position={[0, 2, 3]} />
    <LandingLight position={[0, -1, -4]} rotation={[-0.05, 0, 0]} onGear />
  </Lights>
);
```

Put it inside the aircraft. A lamp shines along its group's -Z.

## Core Patterns

### On a model's nodes

`target` puts a light on a node of the loaded model, in its frame, so it moves with it: `<NavigationLight side="left"
target={nodes.Nav_L} />`. Left out, it sits where it is in the tree.

### The exposure

`exposure` is the number one cd/m² is drawn as: it must match the scene's own light. The default is EV100 3, a
floodlit apron at night. By day, a 40 cd light is hard to see: that is right.

```tsx
import { exposureEv100 } from "@aeronautic/lights";
import { Lights } from "@aeronautic/lights/react";

// A clear dusk
export const AtDusk = () => <Lights exposure={exposureEv100(6)} />;
```

### Switches and gear

Each light has `on`, true by default: `<LandingLight lamp="taxi" on={isTaxiing} />`. `onGear` holds a lamp off until the
gear is down: from `gear`, or from the flight in a `<FlightProvider>`. `illuminates` says whether it lights the scene too.

### Read them inside

```tsx
import { useLights } from "@aeronautic/lights/react";

// A child of <Lights>: it renders when the number changes
export const LitLog = () => {
  const lit = useLights((lights) => lights.lit);

  console.log(lit);

  return null;
};
```

### Without React

```ts
import { Lights } from "@aeronautic/lights";
import type { Object3D, Scene } from "three";

export const addLights = (scene: Scene, jet: Object3D) => {
  const lights = new Lights({
    navigationLights: [{ side: "left", at: [-7, 0, 1] }],
  });

  const taxi = lights.addLandingLight({ at: [0, -1, -6], lamp: "taxi" });

  // A light added is switched, or removed, by what it returns
  taxi.on = false;
  jet.add(lights.group);
  scene.add(lights.volumes);

  return lights;
};
```

## Common Mistakes

- **Raising a light's candela because it looks dim.** Set `exposure` to the scene's: the rest follows.
- **A bright lens on the model as well.** Set that material's `emissiveIntensity` to 0, or the light counts twice and blinks from afar.
- **Lights inside `<Volumes>` seen from kilometres away.** Give `<Lights pass={null}>`: they are finer than its target.
- **A green light on the left.** `side="left"` is the pilot's left, red. The model flies along -Z unless `forward` says otherwise.
- **A lamp that lights the belly.** It shines along -Z: turn its group, or give `direction`.

## Completion

- From dead ahead both wingtips show, from behind only the white one.
- The landing light comes on when the gear is down and it is `on`.
