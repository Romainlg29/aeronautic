---
name: add-explosions-and-damage
description: >
  Use when a three.js or React Three Fiber scene needs a game-style explosion (flash, fireball, lingering smoke, sparks),
  or an aircraft should trail smoke and fire from where it is hit, driven by its health; when tuning their size, colour,
  timing or cost, or when the smoke glows at night or does not trail behind.
metadata:
  purpose: "Documents @aeronautic/damage: <Explosions> and explode(), <Damage> and <DamagePoint>, the look they share, quality, and the vanilla classes."
  type: framework
  framework: "react"
  library: "@aeronautic/damage"
  library_version: "1.0.0-beta.0"
sources:
  - "Romainlg29/aeronautic:packages/damage/src/explosions/explosionsOptions.ts"
  - "Romainlg29/aeronautic:packages/damage/src/trail/damageOptions.ts"
  - "Romainlg29/aeronautic:packages/damage/src/look.ts"
  - "Romainlg29/aeronautic:packages/damage/src/react/Explosions.tsx"
  - "Romainlg29/aeronautic:packages/damage/src/react/DamagePoint.tsx"
requires:
  - "@aeronautic/core#share-one-flight"
---

# Explosions and damage

Two stylized effects. Their defaults are chosen by eye, not measured: change any of them to taste, and never quote one as a
fact about a real explosion.

## Setup

```sh
pnpm add @aeronautic/damage@beta @aeronautic/core@beta three@~0.187
```

It needs a `WebGPURenderer` (`gl={webgpuGl()}` from `@aeronautic/core/react`).

```tsx
import {
  Damage,
  DamagePoint,
  Explosions,
  useExplosions,
} from "@aeronautic/damage/react";

const Target = () => {
  const explode = useExplosions((state) => state.explode);

  return (
    <mesh onClick={(event) => explode({ position: event.point.toArray() })}>
      <boxGeometry args={[4, 4, 4]} />
    </mesh>
  );
};

export const Battle = () => (
  <>
    <Explosions radiusMeters={12}>
      <Target />
    </Explosions>
    <Damage airspeedMetersPerSecond={200}>
      <DamagePoint position={[0.6, 0, 5]} smoke={1} fire={1} />
    </Damage>
  </>
);
```

One `<Explosions>` serves the whole scene. `<Damage>` goes inside each aircraft's group.

## Core Patterns

### Blow up something that moves

`velocityMetersPerSecond`, in world axes, carries the fireball on before it slows. `scale` is against `radiusMeters`.

```tsx
import type { ExplosionsHandle } from "@aeronautic/damage/react";
import type { Object3D, Vector3 } from "three";

export const destroy = (
  explosions: ExplosionsHandle,
  jet: Object3D,
  velocity: Vector3,
) => {
  explosions.explode({
    position: jet.position.toArray(),
    velocityMetersPerSecond: velocity.toArray(),
    scale: 1.5,
  });
  jet.visible = false;
};
```

### Follow an aircraft's health

Change `smoke` and `fire`, 0 to 1. The smoke already in the air keeps what it left with. A point taken out leaves its smoke
to fade.

```tsx
import { Damage, DamagePoint } from "@aeronautic/damage/react";

export const EngineDamage = ({ health }: { health: number }) => (
  <Damage>
    {health < 0.8 && (
      <DamagePoint
        position={[0.6, 0, 5]}
        smoke={1 - health}
        fire={health < 0.3 ? 1 : 0}
      />
    )}
  </Damage>
);
```

Inside a `<FlightProvider>` the airspeed and the angles come from the shared flight.

### Match the light

Both take `sunDirection`, `sunColor`, `sunIntensity`, `skyColor` and `skyIntensity`, as `<Contrails>` does, and `fireColor`,
`fireBrightness`, `smokeColor`, `fadedSmokeColor`, `smokeOpacity` and `lightIntensity`.

### Without React

```ts
import { Damage, Explosions } from "@aeronautic/damage";
import { Group, Scene } from "three";

const scene = new Scene();
const jet = new Group();
const explosions = new Explosions();
const damage = new Damage({ airspeedMetersPerSecond: 200 });

scene.add(explosions.group, jet);
jet.add(damage.group);

const engine = damage.addPoint({ at: [0.6, 0, 5], smoke: 0.5 });

engine.update({ smoke: 1, fire: 1 });
explosions.explode({ position: [0, 20, -80] });
```

Nothing is called each frame. Call `dispose()` when done.

### Pausing

`<EffectClock timeScale={0}>` from `@aeronautic/core/react` holds both with every other effect. `timeScale` on either slows
it alone.

## Common Mistakes

### An explosion that stays with an aircraft at the origin

When the aircraft stays put and the world goes by, the air has to move: `windMetersPerSecond={[0, 0, airspeed]}` on
`<Explosions>`. `<Damage>` does it by itself, from the airspeed.

### Smoke that glows at night

The defaults are daylight. Bring `sunIntensity` and `skyIntensity` down with the scene's own lights.

### One `<Explosions>` for each explosion

Each has its own lights, and adding a light compiles every material again. Keep one, and call `explode()`.

### Slow when smoke fills the screen

The cost is overdraw. Put the effects in `<Volumes>` from `@aeronautic/core/react`, or lower `quality`.

## Completion

- An explosion flashes, burns and leaves smoke that fades, with no error in the console.
- The smoke trails behind the aircraft, not ahead: if not, set `forward` and `up`.
- By night, the smoke is dark and the fire is not.
