---
name: add-a-cockpit-hud
description: >
  Use when a cockpit in three.js or React Three Fiber needs a head-up display (HUD): a pitch ladder, horizon, flight path
  marker, airspeed, altitude, heading and bank on the glass; or when HUD symbols drift off the horizon, are too dim, too
  coarse or do not show, a symbol of your own has to lie on something in the world,
  or the HUD needs another colour, size, shape, layout or a round glass.
metadata:
  purpose: "Documents @aeronautic/hud: <Hud> at the pilot's eye, its symbol components, how to restyle, replace or hide each, HudReadout, HudTape, HudText and HudSymbol, units, brightness, the glass and the field of view, globes, volume passes, and the vanilla class."
  type: framework
  framework: "react"
  library: "@aeronautic/hud"
  library_version: "1.0.0-beta.0"
sources:
  - "Romainlg29/aeronautic:packages/hud/src/Hud.ts"
  - "Romainlg29/aeronautic:packages/hud/src/hudOptions.ts"
  - "Romainlg29/aeronautic:packages/hud/src/HudPen.ts"
  - "Romainlg29/aeronautic:packages/hud/src/HudSituation.ts"
  - "Romainlg29/aeronautic:packages/hud/src/react/Hud.tsx"
  - "Romainlg29/aeronautic:packages/hud/src/react/HudParts.tsx"
  - "Romainlg29/aeronautic:packages/hud/src/react/HudOwnParts.tsx"
  - "Romainlg29/aeronautic:packages/hud/src/symbols/symbolTypes.ts"
  - "Romainlg29/aeronautic:packages/hud/src/symbols/tape.ts"
requires:
  - "@aeronautic/core#share-one-flight"
---

# A cockpit HUD

The symbols are drawn at infinity through a glass before the pilot's eye, so they lie on the world. For numbers over the
page rather than in the cockpit, use HTML and `useFlight` from `@aeronautic/core/react`.

## Setup

```sh
pnpm add @aeronautic/hud@beta @aeronautic/core@beta three@~0.187
```

It needs a `WebGPURenderer` (`gl={webgpuGl()}` from `@aeronautic/core/react`).

```tsx
import { FlightProvider } from "@aeronautic/core/react";
import { Hud } from "@aeronautic/hud/react";
import type { ReactNode } from "react";

// `position` is the pilot's eye in the aircraft, where the camera goes too
export const Cockpit = ({ jet }: { jet: ReactNode }) => (
  <FlightProvider initialValues={{ airspeedMetersPerSecond: 220 }}>
    <group>
      {jet}
      <Hud position={[0, 1, -3.74]} />
    </group>
  </FlightProvider>
);
```

The pitch, bank and heading are read from the group's own rotation in the world. The speeds, the altitude, the load factor
and the flight path come from the flight.

## Core Patterns

### Choose the symbols

With no children it shows `<HudDefaults>`. Any child replaces them.

```tsx
import {
  Hud,
  HudAirspeed,
  HudAltitude,
  HudFlightPathMarker,
  HudPitchLadder,
  HudReadout,
} from "@aeronautic/hud/react";

export const Plain = () => (
  <Hud units="metric" airspeedReference="true">
    <HudPitchLadder />
    <HudFlightPathMarker />
    <HudAirspeed />
    <HudAltitude />
    <HudReadout
      label="THR"
      value={({ flight }) => flight.throttle * 100}
      position={[0.125, -0.112]}
    />
  </Hud>
);
```

`position` is in radians from the middle of the field of view. There are also `<HudBoresight>`, `<HudHeading>`, `<HudBank>`
and `<HudAngleOfAttack>`, which waits for the gear.

### Change some, keep the rest

A symbol beside `<HudDefaults>` takes the place of the default of its kind. A readout does by `name`: `loadFactor`,
`peakLoadFactor`, `mach` or `angleOfAttackReadout`, and then needs no `value`.

```tsx
import {
  Hud,
  HudBank,
  HudBoresight,
  HudDefaults,
  HudReadout,
  HudText,
} from "@aeronautic/hud/react";

export const Changed = () => (
  <Hud chromaticity={[0.56, 0.43]}>
    <HudDefaults />
    <HudBoresight shape="waterline" sizeRadians={0.018} />
    <HudBank visible={false} />
    <HudReadout name="mach" position={[0.125, -0.112]} scale={1.2} />
    <HudText
      text="PULL UP"
      scale={2}
      chromaticity={[0.64, 0.33]}
      visible={({ flight }) => flight.altitudeMeters < 150}
    />
  </Hud>
);
```

Every symbol takes `visible` (or a function, asked each frame), `scale`, `chromaticity`, `brightness`, `lineWidthScale` and
`characterHeightRadians`. Each has its own shape props too, in its options type: `HudPitchLadderOptions`, `HudTapeLook` (the
airspeed's, the altitude's and `<HudTape>`'s), `HudHeadingOptions`, `HudBankOptions`. `display="box"` leaves only the number
of a scale.

### A round glass

Set `glassCornerMeters` to half the glass's size and `fieldCornerRadians` to half the field of view, then bring the scales in
with `position` and `scale`.

### A symbol on something in the world

`draw` runs every frame: allocate nothing in it.

```tsx
import type { HudPen, HudSituation } from "@aeronautic/hud";
import { Hud, HudDefaults, HudSymbol } from "@aeronautic/hud/react";
import { Vector2, Vector3 } from "three";

const RUNWAY = new Vector3(0, 0, -8000);
const at = new Vector2();

const drawRunway = (pen: HudPen, situation: HudSituation) => {
  if (situation.project(RUNWAY, at)) pen.circle(at.x, at.y, 0.012);
};

export const Approach = () => (
  <Hud>
    <HudDefaults />
    <HudSymbol draw={drawRunway} />
  </Hud>
);
```

### The brightness

`exposure` is the number one cd/m² is drawn as, and must match the scene's. The default is EV100 15, a sunny day.
`luminanceCandelasPerSquareMeter` is the pilot's knob: 8200 by day, a few at night.

### On a globe

Give `worldUp` and `worldNorth` for where the aircraft is, and change them as it flies.

### Without React

```ts
import { Flight } from "@aeronautic/core";
import { defaultHudSymbols, Hud, hudReadout } from "@aeronautic/hud";
import type { Object3D } from "three";

export const addHud = (jet: Object3D, flight: Flight) => {
  const hud = new Hud({ flight, symbols: defaultHudSymbols() });

  hud.addSymbol(hudReadout({ value: ({ flight }) => flight.throttle }));
  hud.group.position.set(0, 1, -3.74);
  jet.add(hud.group);

  return hud;
};
```

## Common Mistakes

- **Nothing shows.** The camera must be behind the glass, 0.3 m from the eye, and its `near` under that: 0.05, say.
- **The symbols are cut off.** They show only through the glass. Put the camera at the eye, or raise `glassWidthMeters` and
  `glassHeightMeters`.
- **The horizon is off the ground's.** A flat ground that ends has its edge below the true horizon. Make it larger.
- **Too dim or blinding.** Set `exposure` to the scene's first, then the luminance.
- **The sky is drawn over it.** Under an atmosphere drawn after the scene, give `pass` a `createVolumePass` or
  `createVolumeLayer` with `resolutionScale: 1`. `<Volumes>`' own half resolution is too coarse, so it is not used.
- **A pane in the way.** The glass itself is yours to model, transparent, within 1 cm of where the HUD has it.

## Completion

- The horizon line stays on the horizon as the aircraft pitches and rolls.
- In level flight the flight path marker is on it.
- Moving the camera a few centimetres does not move the symbols on the world.
