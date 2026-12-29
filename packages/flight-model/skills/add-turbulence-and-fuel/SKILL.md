---
name: add-turbulence-and-fuel
description: >
  Use when an aircraft flown by @aeronautic/flight-model must feel rough air or turbulence, share its gusts with the
  pilot's camera shake, get lighter as it burns fuel, or run out of it; or for a fuel gauge, and when turbulence shakes
  the camera but not the aircraft.
metadata:
  purpose: "Documents the weather and the weight in @aeronautic/flight-model: gustMetersPerSecond, the gusts it writes to the flight for <CameraShake>, fuelKilograms, and read('fuel') and read('mass')."
  type: framework
  framework: "react"
  library: "@aeronautic/flight-model"
  library_version: "1.0.0-beta.3"
sources:
  - "Romainlg29/aeronautic:packages/flight-model/src/step/gusts.ts"
  - "Romainlg29/aeronautic:packages/flight-model/src/dynamics.ts"
  - "Romainlg29/aeronautic:packages/flight-model/src/aircraftOptions.ts"
  - "Romainlg29/aeronautic:packages/core/src/CameraShake.ts"
requires:
  - "@aeronautic/flight-model#fly-an-aircraft"
  - "@aeronautic/core#shake-the-camera"
---

# Add turbulence and fuel

Both are off until asked for: the air is still, and nothing gets lighter.

## Setup

```tsx
import { CameraShake, FlightProvider } from "@aeronautic/core/react";
import type { Aircraft, PilotInput } from "@aeronautic/flight-model";
import { FlightModel } from "@aeronautic/flight-model/react";

declare const aircraft: Aircraft;
declare const pilot: Partial<PilotInput>;

export const RoughFlight = () => (
  <FlightProvider>
    <FlightModel
      aircraft={aircraft}
      gustMetersPerSecond={1.5}
      initialPlacement={{
        position: [0, 2000, 0],
        airspeedMetersPerSecond: 200,
      }}
      input={() => pilot}
    />
    <CameraShake />
  </FlightProvider>
);
```

```ts
import { createAircraft, type EngineInput } from "@aeronautic/flight-model";
import type { Object3D } from "three";

export const withFuel = (model: Object3D, engines: EngineInput[]) =>
  createAircraft(model, {
    // All of it, the fuel too
    massKilograms: 20_000,
    fuelKilograms: 8000,
    engines,
  });
```

## Core Patterns

### How rough

`gustMetersPerSecond` is the root mean square of the gusts up and down: 0.8 is light, 1.5 moderate, 2.3 severe. It can change at
any time. Near the ground the gusts sideways are stronger, and they last less. The same aircraft meets the same gusts each time,
so a flight can be replayed; each aircraft of a fleet has its own.

A steady wind is `windMetersPerSecond`, a separate setting.

### The camera

A `<CameraShake>` on the same flight shakes by the gusts that move the aircraft, in place of its own. They are in the flight as
`gustUpMetersPerSecond` and `gustRightMetersPerSecond`: read them there for a sound or a gauge.

### The fuel

```ts
import type { FlightModel } from "@aeronautic/flight-model";

export const gauge = (model: FlightModel) => ({
  fuelKilograms: model.read("fuel"),
  massKilograms: model.read("mass"),
  kilogramsPerSecond: model.read("fuelFlow"),
});

// Start with less than all of it
export const startLight = (model: FlightModel) =>
  model.place({ airspeedMetersPerSecond: 200, fuelKilograms: 2000 });
```

What is burned follows from the engines' thrust. When none is left the engines stop, and `place()` fills the tanks again.

## Common Mistakes

- **The camera shakes and the aircraft doesn't.** `gustMetersPerSecond` is on `<CameraShake>` only: set it on `<FlightModel>`.
- **`massKilograms` without the fuel in it.** It is the full weight: the empty one is `massKilograms` less `fuelKilograms`.
- **A gauge that says Infinity.** No `fuelKilograms` was given, so the fuel never runs out.
- **Expecting the balance to shift.** The centre of mass stays where it is as fuel burns.

## Completion

- Hands off in moderate gusts, the load factor wanders about 1 g and the aircraft keeps its path.
- `read("mass")` goes down at full throttle, and `read("thrust")` is 0 once `read("fuel")` is.
