---
name: add-explosions-and-damage
description: >
  Use when a three.js or React Three Fiber scene needs a game-style explosion (flash, fireball, lingering smoke, sparks),
  or an aircraft should trail smoke and fire from where it is hit, along its wing or body, driven by its health; when a game has to know which part or system a round or a missile's fragments hit; when tuning their size, colour,
  timing or cost, or when the smoke glows at night or does not trail behind.
metadata:
  purpose: "Documents @aeronautic/damage: <Explosions> and explode(), <Damage> and <DamagePoint>, the look they share, readHitMap, quality, and the vanilla classes."
  type: framework
  framework: "react"
  library: "@aeronautic/damage"
  library_version: "1.0.0-beta.1"
sources:
  - "Romainlg29/aeronautic:packages/damage/src/explosions/explosionsOptions.ts"
  - "Romainlg29/aeronautic:packages/damage/src/trail/damageOptions.ts"
  - "Romainlg29/aeronautic:packages/damage/src/look.ts"
  - "Romainlg29/aeronautic:packages/damage/src/skin/SkinFlow.ts"
  - "Romainlg29/aeronautic:packages/damage/src/explosions/layStarts.ts"
  - "Romainlg29/aeronautic:packages/damage/src/react/Explosions.tsx"
  - "Romainlg29/aeronautic:packages/damage/src/react/DamagePoint.tsx"
  - "Romainlg29/aeronautic:packages/damage/src/hitMap/HitMap.ts"
  - "Romainlg29/aeronautic:packages/damage/src/hitMap/hitMapTypes.ts"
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

### Follow the aircraft's shape

`capture` is the model's shape, a `.shape` file written once by the repository's `shape-capture` command and read by core's
`readCapture`. Hits within a meter of the skin are moved onto it, and smoke and flames run along the wing or the body.
`onSkin={false}` leaves a point where it is: use it for a nozzle. `explode({ aircraft })` sizes the fireball to the aircraft,
in place of `radiusMeters`, and throws the pieces off its wings and body.

```tsx
import { readCapture } from "@aeronautic/core";
import {
  Damage,
  DamagePoint,
  type ExplosionsHandle,
} from "@aeronautic/damage/react";
import type { Object3D } from "three";

// Outside of any component: one file does for every aircraft of its kind
const capture = readCapture(
  await fetch("/jet.shape").then((response) => response.arrayBuffer()),
);

export const HitJet = ({ model }: { model: Object3D }) => (
  <group>
    <primitive object={model} />
    <Damage capture={capture}>
      <DamagePoint position={[-3, 0, -0.5]} fire={0.7} />
      <DamagePoint position={[0.6, 0, 5]} fire={1} onSkin={false} />
    </Damage>
  </group>
);

export const blowUp = (explosions: ExplosionsHandle, model: Object3D) => {
  explosions.explode({ aircraft: { object: model, capture } });
  model.visible = false;
};
```

### Damage the part that is hit

`readHitMap` reads a `.hitmap` file, written once by the repository's `hit-map-capture` command from the model and a list of
its parts. Every place is in the model's own frame: use `worldToLocal`. Pass your own `hit` and `tally`, so that a frame
makes no objects. What a hit does to a part is the game's to decide.

```ts
import { type HitMapHit, readHitMap } from "@aeronautic/damage";
import { type Object3D, Vector3 } from "three";

const response = await fetch("/jet.hitmap");
const jet = readHitMap(await response.arrayBuffer());
const state = jet.state("clean");
const hit: HitMapHit = { part: 0, fraction: 0, position: new Vector3() };
const tally = new Float64Array(jet.parts.length);
const start = new Vector3();
const end = new Vector3();

// A round's way through this frame, as <Gunfire stopRound> gives it, in world axes
export const partHit = (model: Object3D, from: Vector3, to: Vector3) => {
  model.worldToLocal(start.copy(from));
  model.worldToLocal(end.copy(to));

  return jet.trace({ state }, start, end, hit) && jet.parts[hit.part];
};

// The first other part behind that hit, as an engine under the skin
export const partBehind = () => {
  const { part, position } = hit;
  const behind = jet.trace({ state, beyond: part }, position, end);

  return behind && jet.parts[behind.part];
};

// How many of a missile's fragments reach each part, by the part's number
export const fragmentsOn = (model: Object3D, burst: Vector3) => {
  model.worldToLocal(start.copy(burst));

  return jet.burst({ state, fragments: 2000 }, start, tally.fill(0));
};
```

`jet.exposedSquareMeters({ state }, toward)` is how much of each part is seen from a direction: the odds of what a round from
there hits. A server in Rust reads the same file, with the crate `aeronautic-hit-map`, and gives the same hits.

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

### Fire on top of the body instead of out of the nozzle

With a `capture`, a point inside the aircraft is moved out to its skin. Give the nozzle's point `onSkin={false}`.

### Smoke that runs beside the aircraft

`<Damage>` has to sit where the captured model does, in the same group and with no offset. Fins and tailplanes are not in the
captured surface: smoke does not follow them.

### Every hit is on the skin, and no engine is ever hit

`trace` gives the first part, which is the skin. Trace again from `hit.position` with `beyond: hit.part`. A `burst` stops at
the skin too, unless it has a `depthMeters`: how far its fragments go on behind what they hit. What the model does
not have, as a fuel tank, has to be given to the capture as an `inside` box.

## Completion

- An explosion flashes, burns and leaves smoke that fades, with no error in the console.
- The smoke trails behind the aircraft, not ahead: if not, set `forward` and `up`.
- By night, the smoke is dark and the fire is not.
