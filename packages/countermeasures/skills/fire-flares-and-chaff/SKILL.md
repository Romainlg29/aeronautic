---
name: fire-flares-and-chaff
description: >
  Use when an aircraft in three.js or React Three Fiber should release decoy flares or chaff: burning flares that slow,
  fall, light the scene and trail smoke, clouds of glinting chaff, bursts and salvos on a button press, from several
  dispensers in turn.
metadata:
  purpose: "Documents @aeronautic/countermeasures: <Countermeasures> and <CountermeasuresDispenser>, firing by hook or ref, programs, flares and chaff, the wake that carries them, exposure, how many are drawn, and the vanilla class."
  type: framework
  framework: "react"
  library: "@aeronautic/countermeasures"
  library_version: "1.0.0-beta.3"
sources:
  - "Romainlg29/aeronautic:packages/countermeasures/src/Countermeasures.ts"
  - "Romainlg29/aeronautic:packages/countermeasures/src/program.ts"
  - "Romainlg29/aeronautic:packages/countermeasures/src/types.ts"
  - "Romainlg29/aeronautic:packages/countermeasures/src/wake.ts"
  - "Romainlg29/aeronautic:packages/countermeasures/src/react/Countermeasures.tsx"
  - "Romainlg29/aeronautic:packages/countermeasures/src/react/CountermeasuresDispenser.tsx"
requires:
  - "@aeronautic/core#share-one-flight"
---

# Flares and chaff

Each flare is a grain that burns down, slows in the air it was thrown into and falls. Say where the dispensers are, then
fire a program.

## Setup

```sh
pnpm add @aeronautic/countermeasures@beta @aeronautic/core@beta three@~0.188
```

It needs a `WebGPURenderer` (`gl={webgpuGl()}` from `@aeronautic/core/react`).

```tsx
import {
  Countermeasures,
  CountermeasuresDispenser,
  useCountermeasures,
} from "@aeronautic/countermeasures/react";
import { useEffect } from "react";

const FireKey = () => {
  const fire = useCountermeasures((countermeasures) => countermeasures.fire);

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.key === "f" && !event.repeat) fire();
    };

    window.addEventListener("keydown", press);

    return () => window.removeEventListener("keydown", press);
  }, [fire]);

  return null;
};

export const Dispensers = () => (
  <Countermeasures airspeedMetersPerSecond={250}>
    <CountermeasuresDispenser position={[-1, -0.57, 5]} />
    <CountermeasuresDispenser position={[1, -0.57, 5]} />
    <FireKey />
  </Countermeasures>
);
```

Put it inside the aircraft; what it releases stays in the air. `target={node}` puts a dispenser on a node of the model.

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

The hook and the ref both have `release(dispenser, payload)`, one now, `stop()`, which drops what a program has still to
fire, and `clear()`, which puts all out. `useCountermeasures((flares) => flares.burning)` renders with how many burn.

### Where the flares are

For a seeker that chases them, `flares` on the ref lists those in the air: `position` in the world, `velocity` through the
air, its `ageSeconds` and flame's `radiusMeters`, `lit` once burning. Its objects are rewritten every frame: read them in `useFrame`, and copy what you keep.

```tsx
import {
  Countermeasures,
  type CountermeasuresHandle,
} from "@aeronautic/countermeasures/react";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Vector3 } from "three";

export const Decoys = ({ seeker }: { seeker: Vector3 }) => {
  const countermeasures = useRef<CountermeasuresHandle>(null);

  useFrame(() => {
    for (const { position, lit } of countermeasures.current?.flares ?? []) {
      if (lit && position.distanceTo(seeker) < 500) seeker.copy(position);
    }
  });

  return <Countermeasures ref={countermeasures} />;
};
```

Whether a flare outshines its aircraft, in watts per steradian, is in the skill `read-infrared-signature` of
`@aeronautic/core`.

### The program

`burst`, `burstIntervalSeconds`, `salvo`, `salvoIntervalSeconds`, `alternate` and `payload` are props. By default eight flares
over three and a quarter seconds, the dispensers taking turns.

### The exposure

A flare is hundreds of thousands of candela. `exposure` is the number one cd/m² is drawn as, EV100 8 by default:
match it to the scene's light, or the flare burns out the frame, or shows as a dot.

### The aircraft's wake

Chaff and smoke are carried by the air this aircraft leaves behind it. Give its `massKilograms` and `spanMeters`: by default
a 20 t fighter's, 14 m across. A shape read by core's `readCapture` has the span. `loadFactor` is the shared flight's, or a
prop.

```tsx
import { Countermeasures } from "@aeronautic/countermeasures/react";
import type { CapturedShape } from "@aeronautic/core";

export const Transport = ({ capture }: { capture: CapturedShape }) => (
  <Countermeasures
    massKilograms={70_000}
    spanMeters={capture.airframe.spanMeters}
  />
);
```

`massKilograms={0}` leaves no wake: chaff then only falls, at 0.2 m/s.

### Without React

```ts
import { Countermeasures } from "@aeronautic/countermeasures";
import type { Object3D } from "three";

export const addDispensers = (jet: Object3D) => {
  const countermeasures = new Countermeasures({
    dispensers: [{ at: [-1, -0.57, 5] }],
  });

  jet.add(countermeasures.group);

  return countermeasures;
};
```

## Common Mistakes

- **Firing in a render.** It is an action: call `fire()` in an event or an effect.
- **Your button inside takes the default dispensers off.** Any child does: put `<CountermeasuresDefaults />` beside it.
- **Flares that keep up with the aircraft.** The airspeed is 0: give `airspeedMetersPerSecond`, or a `<FlightProvider>`.
- **Reading `_burning` for the flares' places.** It is internal: use `flares`.
- **Old flares vanishing in a long program.** `quality` caps how many are drawn, the oldest dropped first: 64 at `"high"`,
  with 384 `puffs` of smoke each.

## Completion

- One press fires the whole program, from each dispenser in turn, and the flares fall behind.
- The brightest flares light the airframe as they leave.
