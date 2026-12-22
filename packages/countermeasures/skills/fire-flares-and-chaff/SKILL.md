---
name: fire-flares-and-chaff
description: >
  Use when an aircraft in three.js or React Three Fiber should release decoy flares or chaff: burning flares that slow,
  fall, light the scene and trail smoke, clouds of glinting chaff, bursts and salvos on a button press, from several
  dispensers in turn.
metadata:
  purpose: "Documents @aeronautic/countermeasures: <Countermeasures> and <Dispenser>, firing by prop or ref, programs, flares and chaff, exposure, how many are drawn, and the vanilla class."
  type: framework
  framework: "react"
  library: "@aeronautic/countermeasures"
  library_version: "0.2.0"
sources:
  - "Romainlg29/aeronautic:packages/countermeasures/src/Countermeasures.ts"
  - "Romainlg29/aeronautic:packages/countermeasures/src/program.ts"
  - "Romainlg29/aeronautic:packages/countermeasures/src/react/Countermeasures.tsx"
  - "Romainlg29/aeronautic:packages/countermeasures/src/react/Dispenser.tsx"
requires:
  - "@aeronautic/core#share-one-flight"
---

# Flares and chaff

Each flare is a grain that burns down, slows in the air it was thrown into and falls. Say where the dispensers are, then
fire a program.

## Setup

```sh
pnpm add @aeronautic/countermeasures @aeronautic/core three@~0.187
```

It needs a `WebGPURenderer` (`gl={webgpuGl()}` from `@aeronautic/core/react`).

```tsx
import { Countermeasures, Dispenser } from "@aeronautic/countermeasures/react";

export const Dispensers = ({ presses }: { presses: number }) => (
  <Countermeasures fire={presses} flight={{ airspeedMetersPerSecond: 250 }}>
    <Dispenser position={[-1, -0.57, 5]} />
    <Dispenser position={[1, -0.57, 5]} />
  </Countermeasures>
);
```

It fires each time `fire` changes: count the presses. Put it inside the aircraft; what it releases stays in the air.

## Core Patterns

### Fire from the ref

```tsx
import type { CountermeasuresHandle } from "@aeronautic/countermeasures/react";
import { Countermeasures } from "@aeronautic/countermeasures/react";
import { useRef } from "react";

export const Armed = () => {
  const countermeasures = useRef<CountermeasuresHandle>(null);
  const breakLock = () => countermeasures.current?.fire({ payload: "chaff" });

  return (
    <group onClick={breakLock}>
      <Countermeasures ref={countermeasures} />
    </group>
  );
};
```

`release(dispenser, payload)` lets one go now, `stop()` drops what a program has still to fire, `clear()` puts all out.

### The program

`program={{ burst, burstIntervalSeconds, salvo, salvoIntervalSeconds, alternate, payload }}`: by default eight flares
over three and a quarter seconds, the dispensers taking turns.

### The exposure

A flare is hundreds of thousands of candela. `look.exposure` is the number one cd/m² is drawn as, EV100 8 by default:
match it to the scene's light, or the flare burns out the frame, or shows as a dot.

### Without React

```ts
import { Countermeasures } from "@aeronautic/countermeasures";
import type { Object3D } from "three";

export const addDispensers = (jet: Object3D) => {
  const countermeasures = new Countermeasures({
    airframe: { dispensers: [{ at: [-1, -0.57, 5] }] },
  });

  jet.add(countermeasures.group);

  return countermeasures;
};
```

## Common Mistakes

- **`fire={true}`.** It fires when the value changes: pass a count, not a flag that stays on.
- **Flares that keep up with the aircraft.** The airspeed is 0: give `flight`, or a `<FlightProvider>`.
- **Old flares vanishing in a long program.** `quality` caps how many are drawn, the oldest dropped first: 64 at `"high"`.
- **An airframe written inline.** Dispensers rebuild when they change: a module constant, or `<Dispenser>` children.

## Completion

- One press fires the whole program, from each dispenser in turn, and the flares fall behind.
- The brightest flares light the airframe as they leave.
