---
name: add-contrails
description: >
  Use when an aircraft in three.js or React Three Fiber should leave contrails (condensation trails, vapor trails from
  the engines) at altitude: trails that form behind the engines, persist or fade with the humidity, follow turns, sink
  with the wake and thicken in reheat; or when a contrail never appears, is too short or is cut off.
metadata:
  purpose: "Documents @aeronautic/contrails: <Contrails> and <ContrailEngine>, the airframe, the fuel and the day that decide whether a trail forms and lasts, its length and cost, and the vanilla class."
  type: framework
  framework: "react"
  library: "@aeronautic/contrails"
  library_version: "1.0.0-beta.3"
sources:
  - "Romainlg29/aeronautic:packages/contrails/src/Contrails.ts"
  - "Romainlg29/aeronautic:packages/contrails/src/types.ts"
  - "Romainlg29/aeronautic:packages/contrails/src/dragTable.ts"
  - "Romainlg29/aeronautic:packages/contrails/src/react/Contrails.tsx"
  - "Romainlg29/aeronautic:packages/contrails/src/react/ContrailEngine.tsx"
requires:
  - "@aeronautic/core#share-one-flight"
---

# Contrails

A trail forms when the exhaust's mixing line crosses water saturation, and lasts when the air is moister than ice's
saturation. Give the engines, the flight and the day, and it does or does not form as it would.

## Setup

```sh
pnpm add @aeronautic/contrails@beta @aeronautic/core@beta three@~0.187
```

It needs a `WebGPURenderer` (`gl={webgpuGl()}` from `@aeronautic/core/react`) and a camera whose far plane reaches the
end of the trail: at 250 m/s, a minute of it is 15 km.

```tsx
import { ContrailEngine, Contrails } from "@aeronautic/contrails/react";

export const Trails = () => (
  <Contrails
    massKilograms={20_000}
    spanMeters={14}
    airspeedMetersPerSecond={250}
    // The tropopause, 112 % over ice: the trails persist
    altitudeMeters={11_000}
    relativeHumidity={0.66}
  >
    <ContrailEngine position={[-0.6, 0, 7]} />
    <ContrailEngine position={[0.6, 0, 7]} />
  </Contrails>
);
```

## Core Patterns

### Follow the flight

Inside a `<FlightProvider>` it reads the airspeed, the angles, the throttle and the altitude itself. The trail is laid
through the air, so it stays behind in a turn, and a model held still in a showcase trails the same.

### Fade or persist

`relativeHumidity` is over water. What decides is the humidity over ice: past 1 the trail lasts, below it fades in
seconds.

```ts
import { humidityOverWater } from "@aeronautic/contrails/physics";

// 110 % over ice at 217 K, as the prop wants it
console.log(humidityOverWater(1.1, 217));
```

### On a model's nozzles

`<ContrailEngine target={nodes.Exhaust_L} />` starts a trail at a node of the loaded model. Without children `<Contrails>`
has a twin fighter's two engines, `<ContrailsDefaults>`; any child replaces them.

### Start again after a jump

```tsx
import { useContrails } from "@aeronautic/contrails/react";
import { useEffect } from "react";

// A child of <Contrails>: a teleport is no path to lay a trail along
export const ResetOnRespawn = ({ life }: { life: number }) => {
  const reset = useContrails((contrails) => contrails.reset);

  useEffect(() => reset(), [reset, life]);

  return null;
};
```

### The aircraft's own drag, from a `.flight` file

Dry, thrust is the drag. `liftToDrag` estimates it from one number for cruise; `drag` takes it from the file, for every speed
and load, so turns and supersonic flight lay a thicker trail.

```tsx
import { Contrails } from "@aeronautic/contrails/react";
import { capturedDrag, type FlightData } from "@aeronautic/flight-model";
import { useMemo } from "react";

export const Trails = ({ data }: { data: FlightData }) => {
  // Once for a file, not each render
  const drag = useMemo(() => capturedDrag(data), [data]);

  return <Contrails drag={drag} massKilograms={20_000} />;
};
```

`dryThrustNewtons` still caps it: set it to the engines' own.

### Its length

`lengthSeconds` is how much of the flight is drawn, a minute by default.

### Without React

```ts
import { Contrails } from "@aeronautic/contrails";
import type { Object3D, Scene } from "three";

export const addTrails = (scene: Scene, jet: Object3D) => {
  const contrails = new Contrails({ altitudeMeters: 11_000 });

  contrails.object = jet;
  scene.add(contrails.mesh);

  return contrails;
};
```

## Common Mistakes

- **None at 3000 m.** It is too warm there: they form near -50 °C and colder, about 10 km up on a standard day.
- **Cut off in the distance.** The camera's far plane: raise it, or lower `lengthSeconds`.
- **Trails from the wingtips.** Those are the wing's: `@aeronautic/wing-vapor`.
- **Moving the trail with the aircraft's group.** Keep `<Contrails>` inside the aircraft and let it lay the path itself.

## Completion

- `ref.current.state` says whether the trail forms and persists, and where behind the engine it starts.
- The trail starts some 30 m behind the engines, not at the nozzle.
