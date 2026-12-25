---
name: add-tire-smoke-and-spray
description: >
  Use when an aircraft in three.js or React Three Fiber lands, takes off or rolls on a runway: smoke from the tires at
  touchdown, water spray and mist from the wheels on a wet runway, hydroplaning, or a cue for the touchdown's sound.
metadata:
  purpose: "Documents @aeronautic/tires: <Tires> and <Tire>, the ground, contacts from a physics engine, a wet runway, the touchdown count, clearing, and the vanilla class."
  type: framework
  framework: "react"
  library: "@aeronautic/tires"
  library_version: "1.0.0-beta.0"
sources:
  - "Romainlg29/aeronautic:packages/tires/src/Tires.ts"
  - "Romainlg29/aeronautic:packages/tires/src/types.ts"
  - "Romainlg29/aeronautic:packages/tires/src/react/Tires.tsx"
  - "Romainlg29/aeronautic:packages/tires/src/react/Tire.tsx"
requires:
  - "@aeronautic/core#share-one-flight"
---

# Tire smoke and spray

A wheel smokes while the runway spins it up, and throws up water on a wet one. Say where the wheels and the ground are, and
move the aircraft: the speed and the touchdown are read from how it moves.

## Setup

```sh
pnpm add @aeronautic/tires@beta @aeronautic/core@beta three@~0.187
```

It needs a `WebGPURenderer` (`gl={webgpuGl()}` from `@aeronautic/core/react`).

```tsx
import { Tire, Tires } from "@aeronautic/tires/react";

export const Gear = () => (
  <Tires>
    <Tire position={[-1.4, -1.8, 2.5]} radiusMeters={0.38} />
    <Tire position={[1.4, -1.8, 2.5]} radiusMeters={0.38} />
    <Tire position={[0, -1.9, -6]} radiusMeters={0.28} loadNewtons={15_000} />
  </Tires>
);
```

Put it inside the aircraft. A position is the middle of the axle, not the ground under it. `target={node}` puts a tire on a
node of the model, and follows its gear leg.

## Core Patterns

### Where the ground is

`groundY` is its height, world y, 0 by default:

```tsx
import { Tires } from "@aeronautic/tires/react";

export const HighRunway = () => <Tires groundY={12} />;
```

For a runway that slopes, or one on a globe, `ground` takes a three.js `Plane` in world space over it, read every frame.

### Contacts from a physics engine

```tsx
import type { Tire as TireSettings } from "@aeronautic/tires";
import { Tire, Tires } from "@aeronautic/tires/react";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";

type Wheel = { isInContact: boolean; suspensionNewtons: number };

export const SimulatedGear = ({ wheel }: { wheel: Wheel }) => {
  const tire = useRef<TireSettings>(null);

  useFrame(() => {
    if (!tire.current) return;

    tire.current.isOnGround = wheel.isInContact;
    tire.current.loadNewtons = wheel.suspensionNewtons;
  });

  return (
    <Tires>
      <Tire ref={tire} position={[0, 0.4, 0]} />
    </Tires>
  );
};
```

### A wet runway

`waterDepthMeters={0.001}` sprays; from `0.0025` a fast tire hydroplanes. `useTires((tires) => tires.isHydroplaning)` says when.

### The touchdown's sound

`touchdowns` counts them. A child that is not a `<Tire>` still replaces the default tires:

```tsx
import { Tires, TiresDefaults, useTires } from "@aeronautic/tires/react";
import { useEffect } from "react";

const Chirp = ({ play }: { play: () => void }) => {
  const touchdowns = useTires((tires) => tires.touchdowns);

  useEffect(() => {
    if (touchdowns > 0) play();
  }, [touchdowns, play]);

  return null;
};

export const Audible = ({ play }: { play: () => void }) => (
  <Tires>
    <TiresDefaults />
    <Chirp play={play} />
  </Tires>
);
```

### Without React

```ts
import { Tires } from "@aeronautic/tires";
import type { Object3D } from "three";

export const addTires = (jet: Object3D) => {
  const tires = new Tires({
    tires: [{ at: [-1.4, -1.8, 2.5] }, { at: [1.4, -1.8, 2.5] }],
    waterDepthMeters: 0.001,
  });

  jet.add(tires.group);

  return tires;
};
```

## Common Mistakes

- **No smoke: the aircraft stands still.** A model held in place while the world scrolls past has no speed over the ground.
  Move the aircraft.
- **No smoke: it started on its wheels.** A tire first seen on the ground is taken to be rolling already.
- **Smoke in the air, or never.** The wheels never reach the ground: check `groundY`, and that `radiusMeters` is the
  model's.
- **Holding the aircraft still to pause.** The smoke in the air goes on. `<EffectClock timeScale={0}>` from
  `@aeronautic/core/react` holds it with every other effect.
- **Smoke left behind after a restart.** Call `clear()` when you move the aircraft back to the approach.
- **Expecting smoke on a wet runway.** From half a millimetre of water there is none, only spray.

## Completion

- Each wheel leaves one short burst of smoke where it touches, and then rolls clean.
- With water on the runway, sheets of spray leave both sides of each tire as long as it rolls.
