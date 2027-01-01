---
name: add-missile-smoke
description: >
  Use when missiles or rockets in three.js or React Three Fiber should leave smoke trails: a trail that follows the path
  flown, ends at burn-out, stays and fades after the missile is gone, and is dense or faint by the propellant; or when a
  missile's trail vanishes on impact, moves with the world, or stops appearing in a salvo.
metadata:
  purpose: "Documents @aeronautic/contrails' <MissileSmoke> and <MissileMotor>: launch, burn-out and impact, propellants, moving worlds, how many trails at once, and the vanilla class."
  type: framework
  framework: "react"
  library: "@aeronautic/contrails"
  library_version: "1.0.0-beta.3"
sources:
  - "Romainlg29/aeronautic:packages/contrails/src/missile/MissileSmoke.ts"
  - "Romainlg29/aeronautic:packages/contrails/src/missile/MotorTrail.ts"
  - "Romainlg29/aeronautic:packages/contrails/src/missile/propellants.ts"
  - "Romainlg29/aeronautic:packages/contrails/src/missile/missileSmokeOptions.ts"
  - "Romainlg29/aeronautic:packages/contrails/src/react/MissileSmoke.tsx"
  - "Romainlg29/aeronautic:packages/contrails/src/react/MissileMotor.tsx"
requires:
  - "@aeronautic/core#share-one-flight"
---

# Missile smoke

One `<MissileSmoke>` is the air every missile leaves its smoke in. A `<MissileMotor>` in each missile lays a trail along
its path while it burns, and the trail stays when the missile is gone.

## Setup

```sh
pnpm add @aeronautic/contrails@beta @aeronautic/core@beta three@~0.188
```

It needs a `WebGPURenderer` (`gl={webgpuGl()}` from `@aeronautic/core/react`) and a camera whose far plane reaches the
trails: a motor burns over some 3 km.

```tsx
import { MissileMotor, MissileSmoke } from "@aeronautic/contrails/react";

export const Missiles = ({ ids }: { ids: readonly string[] }) => (
  <MissileSmoke altitudeMeters={5_000} relativeHumidity={0.5}>
    {ids.map((id) => (
      // Your missile, moved however your game does
      <group key={id} name={id}>
        <MissileMotor position={[0, 0, 1.5]} propellant="aluminized" />
      </group>
    ))}
  </MissileSmoke>
);
```

## Core Patterns

### Launch, burn-out, impact

A motor is lit when it mounts, or when `lit` turns true for one waiting on its rail. It ends after `burnSeconds`. On
impact unmount the missile: the smoke stays for `smokeSeconds`, 30 by default, and
`windMetersPerSecond` carries it.

```tsx
import { MissileMotor } from "@aeronautic/contrails/react";

export const RailMissile = ({ hasFired }: { hasFired: boolean }) => (
  <group>
    <MissileMotor position={[0, 0, 1.5]} lit={hasFired} />
  </group>
);
```

### How much smoke

`propellant` is `"aluminized"` (dense and white), `"reducedSmoke"` (a haze) or `"minimumSmoke"` (next to nothing). Above
about 9 km each can also trail a contrail. Size the motor with `propellantKilograms`, `burnSeconds`, `thrustNewtons` and
`nozzleDiameterMeters`: the defaults are a Sidewinder's.

### A salvo

The trails share one draw call and a fixed number of places, 8 by default, and past it the oldest goes. Take more,
coarser ones with `quality={{ missiles: 24, puffs: 1024 }}`. Changing it rebuilds the mesh, so not as you play.

### Cost

Smoke older than `thinningAfterSeconds`, 6 by default, is drawn with up to four times fewer puffs; `Infinity`, as `ultra`
has, never thins. A field left out of `quality` is `high`'s. For many trails near the camera, draw them at half resolution
in core's `<VolumePass>` (vanilla: `createVolumePass`, with `smoke.mesh` in `pass.scene` and `backdrop: pass.backdrop`).

### A world that shifts

The smoke stands still in the frame of `<MissileSmoke>`'s own group. Put it in the group a floating origin shifts, or in
the world that flows past a cockpit held still.

### In a headset

It is drawn for both eyes in a WebXR session, with nothing to set. There it is cut where it meets a surface instead of
fading into it. Do not give three 0.188 `reversedDepthBuffer` in a WebGL headset unless you reverse each eye's projection:
three does not, and far things are drawn over near ones.

### Pause and restart

`timeScale={0}` pauses it with the game. `useMissileSmoke((smoke) => smoke.clear)` gives a child the action that takes all
the smoke away.

### Without React

```ts
import { MissileSmoke } from "@aeronautic/contrails";
import type { Object3D, Scene } from "three";

export const createLauncher = (scene: Scene) => {
  const smoke = new MissileSmoke({ altitudeMeters: 5_000 });

  scene.add(smoke.mesh);

  // Call `cut()` on what it returns when the missile hits
  return (nozzle: Object3D) =>
    smoke.addMotor(nozzle, { propellant: "reducedSmoke" });
};
```

## Common Mistakes

- **One `<MissileSmoke>` in each missile.** It unmounts with the missile and takes the smoke with it. Put one round them all.
- **`<MissileSmoke>` inside the launching aircraft.** The trails then turn with the aircraft. Put it in the world.
- **`<Contrails>` for a missile.** That is an aircraft's: it needs engines that keep running and an airframe with lift.
- **Reusing a missile's object without `cut()`.** Vanilla only: the trail follows it to its next place while it burns.
- **Expecting fire.** Add `@aeronautic/afterburner`'s `solid-booster` at the nozzle, with `nozzleRadiusMeters` to match.

## Completion

- The trail starts where the missile was launched, ends where the motor burnt out, and is still there after impact.
- `ref.current.state` has `burning` and `trails`; both come back to 0 half a minute after the last burn-out.
