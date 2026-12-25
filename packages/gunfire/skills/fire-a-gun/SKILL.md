---
name: fire-a-gun
description: >
  Use when an aircraft in three.js or React Three Fiber should show its gun firing: a flickering muzzle flash that lights
  the airframe, streaked tracers, and gun smoke left in the air, on a trigger or in bursts, from one or several muzzles.
metadata:
  purpose: "Documents @aeronautic/gunfire: <Gunfire> and <GunfireMuzzle>, firing by hook or ref, the look's settings, muzzles on a model's nodes, exposure, and the vanilla class."
  type: framework
  framework: "react"
  library: "@aeronautic/gunfire"
  library_version: "1.0.0-beta.0"
sources:
  - "Romainlg29/aeronautic:packages/gunfire/src/Gunfire.ts"
  - "Romainlg29/aeronautic:packages/gunfire/src/gunfireSettings.ts"
  - "Romainlg29/aeronautic:packages/gunfire/src/react/Gunfire.tsx"
  - "Romainlg29/aeronautic:packages/gunfire/src/react/GunfireMuzzle.tsx"
requires:
  - "@aeronautic/core#share-one-flight"
---

# Gun fire

Say where the muzzles are, then hold the trigger. The defaults are visual estimates, not a real gun's numbers: change them
to the look you want, and never present them as data.

## Setup

```sh
pnpm add @aeronautic/gunfire@beta @aeronautic/core@beta three@~0.187
```

It needs a `WebGPURenderer` (`gl={webgpuGl()}` from `@aeronautic/core/react`).

```tsx
import { Gunfire, GunfireMuzzle, useGunfire } from "@aeronautic/gunfire/react";
import { useEffect } from "react";

const TriggerKey = () => {
  const gunfire = useGunfire();

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.key === "g" && !event.repeat) gunfire.start();
    };
    const release = (event: KeyboardEvent) => {
      if (event.key === "g") gunfire.stop();
    };

    window.addEventListener("keydown", press);
    window.addEventListener("keyup", release);

    return () => {
      window.removeEventListener("keydown", press);
      window.removeEventListener("keyup", release);
    };
  }, [gunfire]);

  return null;
};

export const Guns = () => (
  <Gunfire airspeedMetersPerSecond={250}>
    <GunfireMuzzle position={[1.45, 0.4, -3.2]} />
    <TriggerKey />
  </Gunfire>
);
```

Put it inside the aircraft. The smoke and the tracers stay in the air as it flies on.

## Core Patterns

### On a model's muzzle

```tsx
import { useAirframeAnchor } from "@aeronautic/controls/react";
import { Gunfire, GunfireMuzzle } from "@aeronautic/gunfire/react";

// Inside <Airframe>
export const NoseGun = () => {
  const muzzle = useAirframeAnchor("FX_Gun_Muzzle_R");

  return (
    <Gunfire>
      <GunfireMuzzle target={muzzle?.node} />
    </Gunfire>
  );
};
```

It fires where the aircraft points, however the node is turned. `direction` aims it in the node's own frame instead, as for
a turret.

### Bursts, from the ref

```tsx
import { Gunfire, type GunfireHandle } from "@aeronautic/gunfire/react";
import { useRef } from "react";

export const Burst = () => {
  const gunfire = useRef<GunfireHandle>(null);

  return (
    <group onClick={() => gunfire.current?.burst(50)}>
      <Gunfire ref={gunfire} />
    </group>
  );
};
```

The hook and the ref both have `start()`, `stop()`, `burst(rounds)` and `clear()`. `useGunfire((gun) => gun.firing)` renders
when the firing starts and stops.

### By day

`exposure` is the number one cd/m² is drawn as, EV100 8 by default: match it to the scene's light. The smoke is lit only by
`sunIntensity` and `skyIntensity`, both 0 by default, in the scene's light units.

```tsx
import { exposureEv100 } from "@aeronautic/core";
import { Gunfire } from "@aeronautic/gunfire/react";

export const DayGun = () => (
  <Gunfire exposure={exposureEv100(12)} sunIntensity={3} skyIntensity={1} />
);
```

### Pausing

`<EffectClock timeScale={0}>` from `@aeronautic/core/react` holds it with every other effect, and `timeScale` on `<Gunfire>`
slows this one alone.

### Without React

```ts
import { Gunfire } from "@aeronautic/gunfire";
import type { Object3D } from "three";

export const addGun = (jet: Object3D) => {
  const gunfire = new Gunfire({ muzzles: [{ at: [1.45, 0.4, -3.2] }] });

  jet.add(gunfire.group);

  return gunfire;
};
```

## Common Mistakes

- **Firing in a render.** It is an action: call `start()` in an event or an effect.
- **Your trigger inside takes the default muzzle off.** Any child does: put `<GunfireDefaults />` beside it.
- **Black smoke.** Nothing lights it: give `sunIntensity` and `skyIntensity`.
- **Expecting hits.** It draws, and hits nothing: do your own ray cast.
- **Smoke piling up on the muzzle.** The airspeed is 0: give `airspeedMetersPerSecond`, or a `<FlightProvider>`.

## Completion

- The flash flickers at the muzzle and lights the airframe while the trigger is held.
- Tracers streak ahead, and the smoke stays behind.
