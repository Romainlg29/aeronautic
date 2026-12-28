---
name: fly-an-aircraft
description: >
  Use when a three.js or React Three Fiber app needs an aircraft that flies by physics from a stick and a throttle: a
  flight model from a loaded model's shape, thrust from its engines, stalls, g limits, wind and altitude, one aircraft on
  the main thread or many in a worker; or when an aircraft tumbles, sinks or will not turn.
metadata:
  purpose: "Documents @aeronautic/flight-model: createAircraft from a model, <FlightModel> and its pilot input, engines from afterburner settings, the Simulation class, workers, and what to check when it flies badly."
  type: framework
  framework: "react"
  library: "@aeronautic/flight-model"
  library_version: "1.0.0-beta.2"
sources:
  - "Romainlg29/aeronautic:packages/flight-model/src/FlightModel.ts"
  - "Romainlg29/aeronautic:packages/flight-model/src/types.ts"
  - "Romainlg29/aeronautic:packages/flight-model/src/capture/readFlightData.ts"
  - "Romainlg29/aeronautic:packages/flight-model/src/capture/additions.ts"
  - "Romainlg29/aeronautic:packages/flight-model/src/react/index.tsx"
requires:
  - "@aeronautic/core#share-one-flight"
---

# Fly an aircraft

The aircraft's lift, drag and inertia come from its model's shape, its thrust from its engines' settings. You give the
mass, where the engines are, and what the pilot does.

## Setup

```sh
pnpm add @aeronautic/flight-model@beta @aeronautic/wing-vapor@beta @aeronautic/core@beta three@~0.187
```

```tsx
import { resolveAfterburnerParams } from "@aeronautic/afterburner";
import { FlightProvider } from "@aeronautic/core/react";
import { createAircraft } from "@aeronautic/flight-model";
import { FlightModel } from "@aeronautic/flight-model/react";
import { useMemo } from "react";
import type { Object3D } from "three";

declare const pilot: { throttle: number; pitch: number; roll: number };

export const Jet = ({ model }: { model: Object3D }) => {
  // Measures the model: once, not in a render
  const aircraft = useMemo(
    () =>
      createAircraft(model, {
        massKilograms: 12_000,
        engines: [
          {
            settings: resolveAfterburnerParams({ nozzleRadiusMeters: 0.4 }),
            at: [0, 0, 6],
          },
        ],
      }),
    [model],
  );

  return (
    <FlightProvider>
      <FlightModel
        aircraft={aircraft}
        initialPlacement={{
          position: [0, 2000, 0],
          airspeedMetersPerSecond: 200,
        }}
        input={() => pilot}
      >
        <primitive object={model} />
      </FlightModel>
    </FlightProvider>
  );
};
```

The model must be in metres, with its origin at its centre of mass, or give `centreOfMass`.

## Core Patterns

### The pilot

`input` is called every frame: `throttle` 0 to 1.1, `pitch`, `roll` and `yaw` -1 to 1. Return an object you keep, not a
new one. The flight computer holds the g and the angle of attack inside the aircraft's limits.

### The other effects

`<FlightModel>` writes the nearest `<FlightProvider>`, so plumes, vapor, contrails and surfaces inside it follow with
nothing passed to them.

### Move it

`ref.current.place({ position, airspeedMetersPerSecond })` puts it somewhere else. `initialPlacement` is read once.

### Without React

```ts
import { FlightModel, type Aircraft } from "@aeronautic/flight-model";
import type { Object3D } from "three";

export const fly = (aircraft: Aircraft, model: Object3D) => {
  const flightModel = new FlightModel({ aircraft });

  flightModel.place({ position: [0, 2000, 0], airspeedMetersPerSecond: 200 });
  flightModel.input({ throttle: 0.9 });

  return (deltaSeconds: number) => {
    flightModel.update(deltaSeconds);
    flightModel.pose(model);
  };
};
```

### In a worker

Give `createWorker={() => new Worker(new URL("./flight.worker.ts", import.meta.url), { type: "module" })}`, with a file whose
one line is `import "@aeronautic/flight-model/worker"`. One aircraft takes about
0.06 ms a frame and needs none; dozens do. Fly those together, in one `FlightModel` class given an array of aircraft and one
worker, not in a `<FlightModel>` each.

### From a file, not the model

When the model is known ahead of time, capture it once in the aeronautic repository, with Rust:
`cargo run --release --bin flight-capture -- jet.glb --play ANIM_Gear_Retract=1 --without 'PYLON_*'`. It writes `jet.flight`,
48 kB, which flies with no model on the page:

```ts
import { buildAircraft, readFlightData } from "@aeronautic/flight-model";

export const loadJet = async () => {
  const response = await fetch("/jet.flight");

  return buildAircraft(readFlightData(await response.arrayBuffer()), {
    massKilograms: 20_000,
  });
};
```

A Rust server reads the same file with the crate `aeronautic-flight-data`.

The gear's drag is measured in the same run. For stores and open bays, add `--states states.json`, a list such as
`[{ "name": "bay open", "play": { "ANIM_Bay_Open": 1 } }]`, and fly them by those names, in any combination:

```tsx
import type { Aircraft } from "@aeronautic/flight-model";
import { FlightModel } from "@aeronautic/flight-model/react";

declare const aircraft: Aircraft;

export const Loaded = () => (
  <FlightModel aircraft={aircraft} carried={{ "bay open": 1 }} />
);
```

Without React it is `flightModel.carry({ "bay open": 1 })`. They add drag, not weight. A name that was not captured throws.

### Stand on the ground, take off and land

Give `wheels` to `createAircraft` or `buildAircraft`, by the axles' nodes or points with the gear down, and `groundY` to the
model: a height, or `(x, z) => height` from the terrain. `brake` is a control, 0 to 1.

```tsx
import type { Aircraft } from "@aeronautic/flight-model";
import { FlightModel } from "@aeronautic/flight-model/react";

declare const aircraft: Aircraft; // built with wheels: [{ at: [-1.4, -2, 1] }, …]

export const Parked = () => (
  <FlightModel
    aircraft={aircraft}
    groundY={0}
    initialPlacement={{ isOnGround: true }}
    input={() => ({ throttle: 0, brake: 1 })}
  />
);
```

Each frame, `model.writeWheel(tire, 0)` writes the first wheel's `isOnGround` and `loadNewtons` to a `<Tire>`'s ref of
`@aeronautic/tires`, which then smokes when it touches.

## Common Mistakes

- **It tumbles at once.** The centre of mass is off: the origin is not there, or the model is not in metres.
- **It sinks.** Too slow for its weight, or the thrust is too low: check `massKilograms` and the engines' settings.
- **`createAircraft` on every render.** It measures the whole model: memoise it.
- **A position on the `<FlightModel>`.** It writes its own each frame: use `initialPlacement` and `place()`.
- **Full pedal turns a tailless aircraft round.** It has no fin: lower `limits.sideslipRadians`.
- **Expecting the ground.** There is none without `groundY`, and only wheels touch it: with the gear up, end the flight at the
  terrain yourself.
- **It rolls and never lifts its nose.** The main wheels are too far behind the centre of mass: about a meter is right.

## Completion

- Hands off, at 200 m/s and enough thrust, it holds its path.
- Full aft stick reaches its g limit and holds it, and does not spin.
