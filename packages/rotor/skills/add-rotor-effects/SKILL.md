---
name: add-rotor-effects
description: >
  Use when a helicopter, tiltrotor, drone or propeller aircraft in three.js or React Three Fiber needs its rotor drawn: blades with motion
  blur, downwash that kicks up dust, sand, snow or sea spray (brownout, whiteout), or condensation spiralling off the
  blade tips; or when the dust never appears, sits at the wrong height, or the blades strobe.
metadata:
  purpose: "Documents @aeronautic/rotor: <Rotor> and its parts, the rotor and the ground that decide what is lifted, the shutter that blurs the blades, the air it moves, and the vanilla class."
  type: framework
  framework: "react"
  library: "@aeronautic/rotor"
  library_version: "1.0.0-beta.2"
sources:
  - "Romainlg29/aeronautic:packages/rotor/src/Rotor.ts"
  - "Romainlg29/aeronautic:packages/rotor/src/types.ts"
  - "Romainlg29/aeronautic:packages/rotor/src/surfaces.ts"
  - "Romainlg29/aeronautic:packages/rotor/src/react/Rotor.tsx"
  - "Romainlg29/aeronautic:packages/rotor/src/react/RotorParts.tsx"
requires:
  - "@aeronautic/core#share-one-flight"
---

# Rotor effects

The weight on the disc sets how fast the air goes down, runs out along the ground, and what it lifts there. Give the
rotor, the mass, the height of the ground and what it is made of.

## Setup

```sh
pnpm add @aeronautic/rotor@beta @aeronautic/core@beta three@~0.187
```

It needs a `WebGPURenderer` (`gl={webgpuGl()}` from `@aeronautic/core/react`), metres, and a world whose +Y is up.

```tsx
import { Rotor } from "@aeronautic/rotor/react";

// Inside the helicopter's group, at the hub, in place of the model's blades
export const MainRotor = () => (
  <Rotor
    position={[0, 3.8, 0]}
    radiusMeters={8.18}
    blades={4}
    chordMeters={0.53}
    rotorSpeedRadiansPerSecond={27}
    massKilograms={8000}
    surface="dust"
    groundY={0}
  />
);
```

## Core Patterns

### Choose the ground

`surface` is `"dust"`, `"sand"`, `"snow"`, `"water"` or `"hard"` (nothing is lifted), or numbers over dust's. `groundY` is
its height in the world: over terrain, keep it at the height under the hub.

### Choose what is drawn

Without children it draws everything. Any child replaces that.

```tsx
import { Rotor, RotorBlades } from "@aeronautic/rotor/react";

// A tail rotor lifts to the side, and has no ground to blow on
export const TailRotor = () => (
  <Rotor
    position={[0.35, 3.9, 9.8]}
    up={[1, 0, 0]}
    radiusMeters={1.68}
    chordMeters={0.25}
    rotorSpeedRadiansPerSecond={124}
    massKilograms={400}
  >
    <RotorBlades />
  </Rotor>
);
```

The others are `<RotorTipVortices>` and `<RotorOutwash>`.

### Draw a propeller

It is a rotor that lifts forward, with its blades turned to the disc. Give it `<RotorBlades>` alone: the other two parts are
for a disc that lies flat.

```tsx
import { Rotor, RotorBlades } from "@aeronautic/rotor/react";

export const Propeller = () => (
  <Rotor
    position={[0, 0, -3]}
    up={[0, 0, -1]}
    forward={[0, 1, 0]}
    radiusMeters={0.95}
    blades={2}
    chordMeters={0.14}
    rootMeters={0.12}
    coningRadians={0}
    twistRadians={0.4}
    bladePitchRadians={0.3}
    rotorSpeedRadiansPerSecond={250}
  >
    <RotorBlades />
  </Rotor>
);
```

### Start up and stand on the ground

Change `rotorSpeedRadiansPerSecond` from 0 up: the blades go from still to blurred, and the lift comes with the speed. On
its wheels a helicopter lifts less than its weight: give `thrustNewtons`.

### Follow the flight

Inside a `<FlightProvider>` it reads the airspeed, the angles, the load factor and the air itself. In fast forward flight
the wake no longer strikes the ground, and the dust stops.

### Move other things with the downwash

```tsx
import { useRotor } from "@aeronautic/rotor/react";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { Vector3, type Mesh } from "three";

const place = new Vector3();
const air = new Vector3();

// A child of <Rotor>
export const Leaf = () => {
  const rotor = useRotor();
  const leaf = useRef<Mesh>(null);

  useFrame((_state, deltaSeconds) => {
    if (!leaf.current) return;

    rotor.airVelocityAt(leaf.current.getWorldPosition(place), air);
    leaf.current.rotation.y += air.length() * deltaSeconds;
  });

  return (
    <mesh ref={leaf}>
      <planeGeometry />
    </mesh>
  );
};
```

### Without React

```ts
import { Rotor } from "@aeronautic/rotor";
import type { Object3D } from "three";

export const addRotor = (helicopter: Object3D) => {
  const rotor = new Rotor({ massKilograms: 8000, surface: "water" });

  rotor.group.position.set(0, 3.8, 0);
  helicopter.add(rotor.group);

  return rotor;
};
```

### Pausing

`<EffectClock timeScale={0}>` from `@aeronautic/core/react` holds the blades and the dust with every other effect.
`timeScale` on `<Rotor>` slows this one alone.

## Common Mistakes

- **No dust.** The hub is too high over `groundY`, the airspeed is over some 25 m/s, the surface is `"hard"`, or the rotor
  turns too slowly to lift. `state.liftedKilogramsPerSecond` says which way it goes.
- **Dust floating or buried.** `groundY` is in the world, not in the helicopter's frame.
- **No vortices.** The air is too dry: they show from about 80 % humidity.
- **Two sets of blades.** Hide the model's own while `<RotorBlades>` is mounted.
- **Blades that are hard to see.** At the default 1/60 s they are, as on film. A shorter `shutterSeconds` sharpens them.
- **Slow with the camera in the dust.** Put the scene in core's `<Volumes>`, and lower `quality`.

## Completion

- `ref.current.state` gives the thrust, the outwash's speed, what is lifted and whether the vortices condense.
- The blades streak at speed and stand still at 0 rad/s.
- The dust rises round the aircraft, stays behind when it moves off, and stops when it climbs away.
