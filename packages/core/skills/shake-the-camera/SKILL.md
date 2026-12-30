---
name: shake-the-camera
description: >
  Use when a camera in three.js or React Three Fiber should shake with an aircraft: turbulence, stall buffet in a hard
  pull, a touchdown, a gun's recoil or a blast felt from the cockpit or a chase view, or when a camera shake drifts,
  fights orbit controls or changes with the frame rate.
metadata:
  purpose: "Documents CameraShake and useCameraShake from @aeronautic/core: what shakes the camera, jolts, the order in the frame, the mount, and turning it off."
  type: core
  library: "@aeronautic/core"
  library_version: "1.0.0-beta.4"
sources:
  - "Romainlg29/aeronautic:packages/core/src/CameraShake.ts"
  - "Romainlg29/aeronautic:packages/core/src/shake/cameraShakeOptions.ts"
  - "Romainlg29/aeronautic:packages/core/src/shake/ShakenWing.ts"
  - "Romainlg29/aeronautic:packages/core/src/react/CameraShake.tsx"
---

# Shake the camera

`<CameraShake>` shakes the canvas's camera from the flight: gusts by the airspeed, the wing's buffet by the angle of
attack and the load factor. It is put on before the frame is drawn and taken off after, so controls never see it.

## Setup

```sh
pnpm add @aeronautic/core@beta three@~0.187
```

```tsx
import { CameraShake, FlightProvider } from "@aeronautic/core/react";

export const Cockpit = () => (
  <FlightProvider initialValues={{ airspeedMetersPerSecond: 220 }}>
    <CameraShake gustMetersPerSecond={1.5} />
  </FlightProvider>
);
```

`gustMetersPerSecond` is 0.8 in light turbulence, 1.5 in moderate, 2.3 in severe, 0 in still air. With `@aeronautic/flight-model`, set it on
`<FlightModel>` too: the camera then shakes by the gusts that move the aircraft.

## Core Patterns

### Jolt it

A jolt is the airframe's change of velocity in m/s, to the camera's right, up and back, and how long it takes in seconds.

```tsx
import { useCameraShake } from "@aeronautic/core/react";
import { useEffect } from "react";

export const Touchdown = ({ isDown }: { isDown: boolean }) => {
  const jolt = useCameraShake((shake) => shake.jolt);

  useEffect(() => {
    if (isDown) jolt([0, 1.5, 0], 0.15);
  }, [isDown, jolt]);

  return null;
};
```

It must sit inside `<CameraShake>`. From outside, use the component's `ref` and call `jolt` on it. For a recoil or a blast,
divide the momentum by the aircraft's mass.

### Move the camera before it

Put what moves the camera inside `<CameraShake>`, or move it at frame priority -1.

```tsx
import { CameraShake, useFrameOrder } from "@aeronautic/core/react";
import { useFrame } from "@react-three/fiber";

const Chase = () => {
  const order = useFrameOrder(-1);

  useFrame(({ camera }) => {
    camera.position.set(0, 4, 18);
  }, order as number);

  return null;
};

export const View = () => (
  <CameraShake>
    <Chase />
  </CameraShake>
);
```

### Another aircraft, another mount

- `wingLoadingKilogramsPerSquareMeter`: 400 is a fighter; a light aircraft at 80 is thrown about more.
- `buffetOnsetRadians`, `buffetRatio`, `buffetHertz`: where the wing starts to buffet, how hard and how fast.
- `mountHertz`, `mountDampingRatio`, `leverMeters`: a seated pilot's head by default. A bolted camera is stiffer: 20 Hz.

### The aircraft's own lift, from a `.flight` file

`lift` with `massKilograms` takes the place of the wing loading: the gusts then shake it by what that wing lifts at its speed
and angle.

```tsx
import { CameraShake } from "@aeronautic/core/react";
import { capturedLift, type FlightData } from "@aeronautic/flight-model";
import { useMemo } from "react";

export const Shaken = ({ data }: { data: FlightData }) => {
  // Once for a file, not each render
  const lift = useMemo(() => capturedLift(data), [data]);

  return <CameraShake lift={lift} massKilograms={20_000} />;
};
```

### Less motion

```tsx
import { CameraShake } from "@aeronautic/core/react";

export const Comfortable = ({ calm }: { calm: boolean }) => (
  <CameraShake strength={calm ? 0 : 1} />
);
```

### Without React

```ts
import { CameraShake, Flight } from "@aeronautic/core";
import { PerspectiveCamera } from "three";

const flight = new Flight({ airspeedMetersPerSecond: 220 });
const camera = new PerspectiveCamera();
const shake = new CameraShake({ flight });

export const frame = (deltaSeconds: number) => {
  shake.restore();
  camera.position.set(0, 1.2, -4);
  shake.update(deltaSeconds);
  shake.apply(camera);
};
```

## Common Mistakes

- **Moving the camera after the shake.** The move writes over it, and nothing shakes.
- **No `restore` in a vanilla loop.** Controls read a shaken camera, and it drifts.
- **A load factor left at 1 in a pull.** The buffet grows with it: write `loadFactor`, or let `track` work it out.
- **A camera at rest in a parked aircraft.** No airspeed is no gust and no buffet: only jolts move it.
- **Jolts in g.** They are m/s: 1.5 over 0.15 s is one g.

## Completion

- The view shakes in rough air, more in a hard pull, and stops with `strength={0}`.
- Orbiting or following still works, and the camera is where it was once the shake stops.
