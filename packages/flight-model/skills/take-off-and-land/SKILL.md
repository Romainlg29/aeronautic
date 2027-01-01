---
name: take-off-and-land
description: >
  Use when an aircraft flown by @aeronautic/flight-model must stand, taxi, brake, take off, land or follow terrain: wheels,
  groundY, brakes, ground effect and tire smoke at the real touchdown; belly landings, tail strikes, crashes; or when it falls through the ground, sits on its
  tail, or rolls without lifting its nose.
metadata:
  purpose: "Documents the ground in @aeronautic/flight-model: the wheels option, groundY from a height or a terrain, brake, isOnGround, groundFriction, wheelsOnGround and height, writeWheel for <Tire>, and readCollisionShape, collision and writeBody for the belly, the tail and the wing tips."
  type: framework
  framework: "react"
  library: "@aeronautic/flight-model"
  library_version: "1.0.0-beta.4"
sources:
  - "Romainlg29/aeronautic:packages/flight-model/src/FlightModel.ts"
  - "Romainlg29/aeronautic:packages/flight-model/src/aircraftOptions.ts"
  - "Romainlg29/aeronautic:packages/flight-model/src/build/wheels.ts"
  - "Romainlg29/aeronautic:packages/flight-model/src/step/ground.ts"
  - "Romainlg29/aeronautic:packages/flight-model/src/step/scrape.ts"
  - "Romainlg29/aeronautic:packages/flight-model/src/collision/readCollisionShape.ts"
requires:
  - "@aeronautic/flight-model#fly-an-aircraft"
---

# Take off and land

An aircraft needs two things to use the ground: `wheels` in its options, and `groundY` on the model. Without `groundY` there is
no ground, whatever the scene draws.

## Setup

```ts
import { createAircraft, type EngineInput } from "@aeronautic/flight-model";
import type { Object3D } from "three";

export const withWheels = (model: Object3D, engines: EngineInput[]) =>
  createAircraft(model, {
    massKilograms: 20_000,
    engines,
    // The middle of each axle with the gear down, in the model's frame
    wheels: [
      { at: [-1.4, -2, 1], radiusMeters: 0.4 },
      { at: [1.4, -2, 1], radiusMeters: 0.4 },
      { at: [0, -2, -5], radiusMeters: 0.3 },
    ],
  });
```

`at` can be a node instead, `{ at: model.getObjectByName("Tire_Left")! }`, whose size gives the radius. Measure with the gear
down. A wheel ahead of the centre of mass steers with the pedals, one behind it brakes; `steerRadians` and `hasBrake` override.
Give one wheel for a bogie, 8 at most.

```tsx
import type { Aircraft, PilotInput } from "@aeronautic/flight-model";
import { FlightModel } from "@aeronautic/flight-model/react";

declare const aircraft: Aircraft;
declare const pilot: Partial<PilotInput>;
declare const heightAt: (x: number, z: number) => number;

export const Runway = () => (
  <FlightModel
    aircraft={aircraft}
    groundY={heightAt}
    initialPlacement={{ position: [0, 0, 0], isOnGround: true }}
    input={() => pilot}
  />
);
```

A flat runway is `groundY={0}`. A function is called three times a frame for each aircraft, on the page even with a worker:
keep it cheap, such as a height map's lookup, not a raycast over the terrain's mesh.

## Core Patterns

### Fly it

- `brake` is a control, 0 to 1. Hold it to stay parked: at idle the engines still push.
- Take off: full throttle, then the stick back near the speed at which the wing carries the weight.
- Land: come in with the gear down, slow the descent just above the runway, then `brake`. The fly-by-wire asks for 2 g at most
  with the gear down.
- `groundFriction` is 0.7 on a dry runway, 0.35 on a wet one, 0.1 on ice.

### Read it

`model.read("wheelsOnGround")` counts the wheels that carry something. `model.read("height")` is how high the centre of mass is
above the ground, in metres.

### Smoke at the touchdown

```tsx
import type { FlightModelHandle } from "@aeronautic/flight-model/react";
import type { Tire as TireSettings } from "@aeronautic/tires";
import { Tire, Tires } from "@aeronautic/tires/react";
import { useFrame } from "@react-three/fiber";
import { type RefObject, useRef } from "react";
import type { Object3D } from "three";

export const MainWheelSmoke = ({
  model,
  wheel,
}: {
  model: RefObject<FlightModelHandle | null>;
  wheel: Object3D;
}) => {
  const tire = useRef<TireSettings>(null);

  // 0 is the first of the aircraft's `wheels`
  useFrame(() => {
    if (tire.current) model.current?.writeWheel(tire.current, 0);
  });

  return (
    <Tires>
      <Tire ref={tire} target={wheel} />
    </Tires>
  );
};
```

### Belly landings, tail strikes and crashes

Only wheels touch until the aircraft has a `collision`. Capture it once in the aeronautic repository, with Rust:
`cargo run --release --bin collision-capture -- jet.glb --play ANIM_Gear_Retract=1 --without 'PYLON_*'`. It writes
`jet.collision`, 8 kB, with the wheels in it, which are used if `wheels` is left out.

```ts
import {
  type AircraftShape,
  type BodyContact,
  buildAircraft,
  type FlightModel,
  readCollisionShape,
} from "@aeronautic/flight-model";
import { Vector3 } from "three";

export const withSkin = async (shape: AircraftShape, url: string) => {
  const file = await fetch(url);

  return buildAircraft(shape, {
    massKilograms: 20_000,
    collision: readCollisionShape(await file.arrayBuffer()),
  });
};

const contact: BodyContact = { position: new Vector3() };

/** Each frame, after `update` */
export const hasCrashed = (model: FlightModel) => {
  model.writeBody(contact);

  // contact.part is the model's name for what is hit, contact.position is in its frame
  return (contact.impactMetersPerSecond ?? 0) > 6;
};
```

Nothing breaks by itself: slower than your limit it slides at 0.2 g and stops. `collision.tailStrikeRadians` is how far the nose
can come up on the runway. For buildings and other aircraft, give `collision.clean.hulls` to a physics engine: each one's
`vertices` is a convex hull.

## Common Mistakes

- **It falls through the ground.** No `groundY`, or no `wheels`. Without `collision` only wheels touch: with the gear
  up or upside down, read `height` and end the flight yourself.
- **It rolls and never lifts its nose.** The main wheels are too far behind the centre of mass: about a metre is right.
- **It sits on its tail.** The main wheels are ahead of the centre of mass: check `centreOfMass`.
- **It floats or sinks into the runway.** The axles were measured with the gear up, or `groundY` is not the drawn height.
- **A wheel's smoke comes from the wrong tire.** `writeWheel`'s index is the order of the `wheels` option.

## Completion

- Placed with `isOnGround`, it stands still with the brake on, its tires at the drawn ground.
- It takes off, and `wheelsOnGround` goes to 0; on landing the smoke starts with the touch, not before.
