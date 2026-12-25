# @aeronautic/hud

[![npm](https://img.shields.io/npm/v/@aeronautic/hud/beta)](https://www.npmjs.com/package/@aeronautic/hud)
[![CI](https://github.com/Romainlg29/aeronautic/actions/workflows/ci.yml/badge.svg)](https://github.com/Romainlg29/aeronautic/actions/workflows/ci.yml)
[![MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

A cockpit's **head-up display** for [React Three Fiber](https://r3f.docs.pmnd.rs)
and three.js, written in TSL for three's `WebGPURenderer`.

- **On the world**: the horizon is the horizon, and the flight path marker is on
  what the aircraft will fly into.
- **Collimated**: the symbols are at infinity. Move the head and they stay on
  the world, and go out at the glass's edge.
- **Stroke-written**: every line and character is a beam 1 mrad wide, at a real
  HUD's luminance and colour.
- **The numbers a pilot flies by**: calibrated airspeed, altitude, heading,
  bank, Mach number, load factor, angle of attack and an approach bracket.
- **Yours to change**: every symbol has its size, shape, colour, brightness and
  place, the glass can be round, and a pen writes symbols of your own.

It is for flying, not aiming: it has no weapon symbols.

**[Docs](https://romainlg29.github.io/aeronautic/docs/hud/start/introduction/)** ·
**[Fly by it](https://romainlg29.github.io/aeronautic/docs/hud/examples/cockpit/)**

## Install

```bash
pnpm add @aeronautic/hud@beta @aeronautic/core@beta three@~0.187
```

The same peer dependencies as the other packages: `@aeronautic/core`, `three`
0.187.x, plus `react` 19 and `@react-three/fiber` 9 (or 10) for
`@aeronautic/hud/react`. It needs a `WebGPURenderer`, which falls back to
WebGL 2 by itself.

## Quick start

Put `<Hud>` at the pilot's eye, in the aircraft, and the camera there too:

```tsx
import { FlightProvider } from "@aeronautic/core/react";
import { Hud } from "@aeronautic/hud/react";
import type { ReactNode } from "react";

export const Cockpit = ({ jet }: { jet: ReactNode }) => (
  <FlightProvider initialValues={{ airspeedMetersPerSecond: 220 }}>
    <group>
      {jet}
      <Hud position={[0, 1, -3.74]} />
    </group>
  </FlightProvider>
);
```

The attitude comes from how the aircraft is turned in the scene. The rest comes
from the shared flight.

## License

[MIT](LICENSE) © Romain Le Gall
