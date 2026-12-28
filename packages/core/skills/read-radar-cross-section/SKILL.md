---
name: read-radar-cross-section
description: >
  Use when a page or game in JavaScript or TypeScript should know how visible an aircraft is to radar: reading a .rcs
  file in the browser, a radar cross-section from any side, detection range, stealth, radar flicker, or matching what a
  Rust server works out from the same file.
metadata:
  purpose: "Documents readRadarCrossSection, RadarCrossSection.look, radarDetectionRangeMeters and radarFlickerSquareMeters from @aeronautic/core."
  type: core
  library: "@aeronautic/core"
  library_version: "1.0.0-beta.1"
sources:
  - "Romainlg29/aeronautic:packages/core/src/radar/readRadarCrossSection.ts"
  - "Romainlg29/aeronautic:packages/core/src/radar/RadarCrossSection.ts"
  - "Romainlg29/aeronautic:packages/core/src/radar/radarLook.ts"
---

# Read a radar cross-section

A `.rcs` file says how large an aircraft looks to a radar, from any side. The repository's `radar-capture` command writes
it from a 3D model, and `readRadarCrossSection` reads it on the page. No WebAssembly is needed.

## Setup

```sh
pnpm add @aeronautic/core@beta three@~0.187
```

```ts
import {
  radarDetectionRangeMeters,
  type RadarLook,
  readRadarCrossSection,
} from "@aeronautic/core";
import { type Object3D, Vector3 } from "three";

// Once for every aircraft of its kind
const response = await fetch("/jet.rcs");
const jet = readRadarCrossSection(await response.arrayBuffer());
const [clean, xBand] = [jet.state("clean"), jet.band("X")];

const toRadar = new Vector3();
const look: RadarLook = { squareMeters: 0, fluctuation: 0 };

export const isFound = (aircraft: Object3D, radar: Vector3): boolean => {
  const meters = radar.distanceTo(aircraft.position);

  // The radar's place in the aircraft's own frame, nose to -Z
  aircraft.worldToLocal(toRadar.copy(radar));
  jet.look(clean, xBand, toRadar, look);

  // A radar that finds 1 m² at 20 km
  return meters < radarDetectionRangeMeters(look, 20_000, 1);
};
```

## Core Patterns

### Ask what the file has

```ts
import { readRadarCrossSection } from "@aeronautic/core";

export const describe = (file: ArrayBuffer) => {
  const { bands, states } = readRadarCrossSection(file);

  return { bands: bands.map((band) => band.name), states };
};
```

`band(name)` and `state(name)` give the numbers that `look` takes, and throw when the file has no such name.

### One flickering scan

```ts
import { radarFlickerSquareMeters, type RadarLook } from "@aeronautic/core";

const standardNormal = () =>
  Math.sqrt(-2 * Math.log(1 - Math.random())) *
  Math.cos(2 * Math.PI * Math.random());

export const scan = (look: RadarLook) =>
  radarFlickerSquareMeters(look, standardNormal());
```

### Agree with a Rust server

The crate `aeronautic-radar-cross-section` gives the same bits for the same direction. Its `look` takes the file's own
axes, so pass it `from_gltf([x, y, z])` of the vector given here.

## Common Mistakes

- **A direction in world space.** It is from the aircraft to the radar, in the aircraft's own frame: nose to -Z, +Y up.
- **No target in a frame.** `look` then makes a new object for each call. Pass one that you keep.
- **Asking `band("X")` each frame.** It searches by name. Ask once.
- **Averaging decibels.** `squareMeters` is a power: average it as it is.

## Completion

- The nose gives a smaller `squareMeters` than the side, on a fighter.
- `state` and `band` do not throw for the names the app uses.
