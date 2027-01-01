# @aeronautic/damage

[![npm](https://img.shields.io/npm/v/@aeronautic/damage/beta)](https://www.npmjs.com/package/@aeronautic/damage)
[![CI](https://github.com/Romainlg29/aeronautic/actions/workflows/ci.yml/badge.svg)](https://github.com/Romainlg29/aeronautic/actions/workflows/ci.yml)
[![MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

<!-- An absolute URL: npm shows this README without the repo around it -->

![An explosion from its flash to its last smoke, and a jet trailing smoke and fire, rendered with @aeronautic/damage](https://raw.githubusercontent.com/Romainlg29/aeronautic/main/.github/assets/damage.png)

Game-style **explosions and battle damage** for
[React Three Fiber](https://r3f.docs.pmnd.rs) and three.js, written in TSL for
three's `WebGPURenderer`.

- **`<Explosions>`**: a flash, a fireball that cools into billowing smoke,
  burning pieces and sparks.
- **`<Damage>`**: smoke and fire trailing from wherever an aircraft is hit,
  swept back by its flight.
- **Shaped by the aircraft**, given its
  [captured shape](https://romainlg29.github.io/aeronautic/docs/core/guides/captured-shapes/):
  smoke and flames run along its wing or its body, and it blows up at its own
  size, its pieces coming off its wings.

- **`readHitMap`**: which part a round or a missile's fragments reach, and what
  is behind it, from a small file
  [captured from the model](https://romainlg29.github.io/aeronautic/docs/damage/guides/hit-map/),
  so that damage lands on the right system.

**The numbers are artistic.** Unlike the other `@aeronautic` packages, every
size, colour, brightness and time was chosen by eye. None describes a real
explosive, weapon or fire. Each is a setting.

**[Docs](https://romainlg29.github.io/aeronautic/docs/damage/start/introduction/)** ·
**[Explosions, live](https://romainlg29.github.io/aeronautic/docs/damage/examples/explosions/)** ·
**[Battle damage, live](https://romainlg29.github.io/aeronautic/docs/damage/examples/battle-damage/)**

## Install

```bash
pnpm add @aeronautic/damage@beta @aeronautic/core@beta three@~0.188
```

The peer dependencies are `@aeronautic/core`, `three` 0.188.x, plus `react` 19
and `@react-three/fiber` 9 (or 10) for `@aeronautic/damage/react`. It needs a
`WebGPURenderer`, which falls back to WebGL 2 by itself: in R3F,
`gl={webgpuGl()}` from `@aeronautic/core/react`.

## Quick start

```tsx
import {
  Damage,
  DamagePoint,
  Explosions,
  type ExplosionsHandle,
} from "@aeronautic/damage/react";
import type { Ref } from "react";

// `explosions.current?.explode({ position: [0, 20, -80] })` sets one off
export const Battle = ({
  explosions,
}: {
  explosions: Ref<ExplosionsHandle>;
}) => (
  <>
    <Explosions ref={explosions} radiusMeters={12} />
    <group>
      <JetModel />
      <Damage airspeedMetersPerSecond={200}>
        <DamagePoint position={[0.6, 0, 5]} smoke={1} fire={1} />
        <DamagePoint position={[3.4, 0, 2.6]} smoke={0.5} />
      </Damage>
    </group>
  </>
);
```

Inside a `<FlightProvider>` from `@aeronautic/core` the airspeed and the angles
are the shared flight's. Without React, `Explosions` and `Damage` from the
package's root are the same as plain classes.

## License

MIT
