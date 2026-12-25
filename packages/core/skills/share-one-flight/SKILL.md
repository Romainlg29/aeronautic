---
name: share-one-flight
description: >
  Use when an aircraft in three.js or React Three Fiber has several @aeronautic effects (afterburner, wing vapor,
  contrails, lights, control surfaces) that must follow the same airspeed, throttle, angle of attack and altitude, when a
  flight model or a moving object should drive them, or when a HUD, a sound or a camera must read the flight without
  React renders. Also to pause every effect or play it in slow motion, and for the standard atmosphere, Mach and moist air numbers.
metadata:
  purpose: "Documents Flight and FlightProvider, the store every @aeronautic effect reads, its units and signs, tracking a moving object, the hooks that read it, and the atmosphere functions."
  type: core
  library: "@aeronautic/core"
  library_version: "1.0.0-beta.0"
sources:
  - "Romainlg29/aeronautic:packages/core/src/Flight.ts"
  - "Romainlg29/aeronautic:packages/core/src/atmosphere.ts"
  - "Romainlg29/aeronautic:packages/core/src/react/FlightProvider.tsx"
  - "Romainlg29/aeronautic:packages/core/src/EffectClock.ts"
---

# One flight for every effect

`@aeronautic/core` holds one aircraft's flight as a mutable store. Every effect inside a `<FlightProvider>` reads it each
frame by itself, so write the flight once and pass nothing to the effects.

## Setup

```sh
pnpm add @aeronautic/core@beta three@~0.187
```

The effects need three's `WebGPURenderer`. In React Three Fiber, `webgpuGl()` makes one:

```tsx
import { FlightProvider, webgpuGl } from "@aeronautic/core/react";
import { Canvas } from "@react-three/fiber";
import type { ReactNode } from "react";

export const Sky = ({ children }: { children: ReactNode }) => (
  <Canvas gl={webgpuGl()}>
    <FlightProvider
      initialValues={{ airspeedMetersPerSecond: 200, altitudeMeters: 3000 }}
    >
      {children}
    </FlightProvider>
  </Canvas>
);
```

On React Three Fiber 10 the prop is `renderer={webgpuGl()}`.

## Core Patterns

### Write it from a flight model

A write is a few property assignments: do it every frame, in `useFrame`, never through React state.

```tsx
import { useFlight } from "@aeronautic/core/react";
import { useFrame } from "@react-three/fiber";

declare const model: { speed: number; alpha: number; load: number };
declare const stick: { x: number; y: number; throttle: number };

export const Pilot = () => {
  const flight = useFlight();

  useFrame(() => {
    flight.set({
      airspeedMetersPerSecond: model.speed,
      angleOfAttackRadians: model.alpha,
      loadFactor: model.load,
      throttle: stick.throttle,
      pitch: stick.y,
      roll: stick.x,
    });
  });

  return null;
};
```

### Or let it watch an object

`track` works out the airspeed, the angles, the load factor and the rates from how the object moves. What it cannot see
(the throttle, the stick) keeps what you write.

```tsx
import { FlightProvider } from "@aeronautic/core/react";
import { useRef } from "react";
import type { Group } from "three";

export const Tracked = () => {
  const jet = useRef<Group>(null);

  return (
    <FlightProvider track={jet} seaLevelY={0} windMetersPerSecond={[5, 0, 0]}>
      <group ref={jet} />
    </FlightProvider>
  );
};
```

### Read it

| For                          | Use                                                        | Renders                             |
| ---------------------------- | ---------------------------------------------------------- | ----------------------------------- |
| An effect, a camera, a sound | `useFlightFrame((values, delta) => …)`                     | never                               |
| A class of your own          | `useFlight()`, then `flight.values` and `flight.version`   | never                               |
| A HUD                        | `useFlight((values) => values.mach, { maximumHertz: 10 })` | when it changes, at most that often |

### Units and signs

- Stick and pedals run -1 to 1: right, aft (nose up) and right pedal are positive.
- Throttle is 0 at idle, 1 at military power, 1.1 at full reheat.
- Flaps, air brake and gear run 0 to 1: 1 is down, out and down.
- Angles are radians, and a name says its unit in full: `altitudeMeters`, `temperatureKelvin`.
- Models fly along -Z with +Y up unless `forward` and `up` say otherwise.

### Pause the game, or slow it down

One clock runs every effect on the page, and `<Airframe>` and `<FlightModel>`. Don't set `timeScale` on each.

```tsx
import { EffectClock } from "@aeronautic/core/react";

export const Clock = ({ isPaused }: { isPaused: boolean }) => (
  <EffectClock timeScale={isPaused ? 0 : 1} />
);
```

Without React, write `effectClock.timeScale`, from `@aeronautic/core`.

### Without React

```ts
import { Flight, moistAir, standardAtmosphere } from "@aeronautic/core";

const flight = new Flight({ airspeedMetersPerSecond: 250 });

flight.set({ altitudeMeters: 11_000, throttle: 1.1 });

console.log(flight.values.mach);
console.log(standardAtmosphere(11_000).temperatureKelvin);
console.log(moistAir(3000, 0.8).dewPointKelvin);
```

Give the same `flight` to each effect as its `flight`.

## Common Mistakes

- **Writing the flight through state or props.** `initialValues` is read once. Write with `flight.set` in the frame.
- **Keeping a copy of `values`.** It is one object, written in place: hold on to it and read it in the frame.
- **`useFlight` on a value that moves every frame, with no `maximumHertz`.** It renders every frame: cap it, or round it.
- **A tracking provider outside the `<Canvas>`.** `track` needs the frame loop: put it inside. Without `track` it can wrap the page's HUD too.
- **Two aircraft in one provider.** Give each its own.
- **A model that flies along another axis.** Say so with `forward` and `up`, on the provider and on each effect.

## Completion

- Changing the throttle in one place moves the plume, the nozzles and the contrail together.
- React DevTools shows no render while the aircraft flies, beyond the HUD's.
