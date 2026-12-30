---
name: read-radar-cross-section
description: >
  Use when an app or game should know how visible an aircraft is to radar: capturing a .rcs file from a 3D model with the
  radar-capture command, reading it in the browser or in Rust, a radar cross-section from any side, detection range,
  stealth, radar flicker, or matching a page with a Rust server.
metadata:
  purpose: "Documents the radar-capture command, and readRadarCrossSection, RadarCrossSection.look, radarDetectionRangeMeters and radarFlickerSquareMeters from @aeronautic/signatures."
  type: core
  library: "@aeronautic/signatures"
  library_version: "1.0.0-beta.0"
sources:
  - "Romainlg29/aeronautic:crates/README.md"
  - "Romainlg29/aeronautic:crates/radar-capture/src/main.rs"
  - "Romainlg29/aeronautic:crates/radar-cross-section/src/lib.rs"
  - "Romainlg29/aeronautic:packages/signatures/src/radar/readRadarCrossSection.ts"
  - "Romainlg29/aeronautic:packages/signatures/src/radar/RadarCrossSection.ts"
  - "Romainlg29/aeronautic:packages/signatures/src/radar/radarLook.ts"
---

# Read a radar cross-section

A `.rcs` file says how large an aircraft looks to a radar, from any side. The repository's `radar-capture` command writes
it from a 3D model, and `readRadarCrossSection` reads it on the page. No WebAssembly is needed.

## Setup

```sh
pnpm add @aeronautic/signatures@beta @aeronautic/core@beta three@~0.187
```

```ts
import {
  radarDetectionRangeMeters,
  type RadarLook,
  readRadarCrossSection,
} from "@aeronautic/signatures";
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

### Capture the file

In a clone of the aeronautic repository, with Rust and a GPU:

```sh
cargo run --release --bin radar-capture -- jet.glb --output jet.rcs \
  --band X --play ANIM_Gear_Retract=1 --absorb 'Airframe_RAM*=10'
cargo run -p aeronautic-radar-cross-section --example show -- jet.rcs
```

The second prints the size level all round, to check it. For the first:

- `--play CLIP=1` poses the model, such as its gear up. `--without NODE` and `--without-material NAME` leave parts out, such
  as a radome, which a radar sees through. `*` stands for anything.
- `--absorb 'MATERIAL=10'` is the decibels a material swallows, from any angle. Everything not named is bare metal.
- `--glass 'MATERIAL=12'` is a pane of so many millimetres, which the radar sees through. Leave out a canopy with a metal
  film. `--skins skins.json` gives a coat or pane layer by layer, so that its echo follows from the angle and the frequency:
  `crates/README.md` has the format.
- `--band` is `L`, `S`, `C`, `X`, `Ku`, `K`, `Ka`, or a name and gigahertz as `search:2.9-3.1`. Repeat it for more.
- `--forward` and `--up` say which way the model faces, by default `0,0,-1` and `0,1,0`. A state whose two sides differ, as
  with a missile under one wing, is found and measured on both by itself, in twice the time. `--both-sides` does so for
  every state, for differences under 2 cm deep or 0.06 m² in all.
- Without a real GPU, pass `--side 33 --views 1`: it is slow, and coarser.
- A capture that stopped goes on from its last finished state when you run the same command again. Until the file is written,
  keep the folder it left next to the output, such as `jet.rcs.finished`.

### Several states in one file

`--states states.json` captures each state of a list, and `state(name)` finds it again:

```json
[
  { "name": "clean" },
  { "name": "bay open", "play": { "ANIM_Bay_Open": 1 } },
  {
    "name": "pylons",
    "attach": [
      { "to": "HP_Wing_L_01", "model": "stores.glb", "node": "STORE_Pylon" }
    ]
  }
]
```

### Ask what the file has

```ts
import { readRadarCrossSection } from "@aeronautic/signatures";

export const describe = (file: ArrayBuffer) => {
  const { bands, states } = readRadarCrossSection(file);

  return { bands: bands.map((band) => band.name), states };
};
```

`band(name)` and `state(name)` give the numbers that `look` takes, and throw when the file has no such name.

### One flickering scan

```ts
import {
  radarFlickerSquareMeters,
  type RadarLook,
} from "@aeronautic/signatures";

const standardNormal = () =>
  Math.sqrt(-2 * Math.log(1 - Math.random())) *
  Math.cos(2 * Math.PI * Math.random());

export const scan = (look: RadarLook) =>
  radarFlickerSquareMeters(look, standardNormal());
```

### Read it in Rust

```toml
aeronautic-radar-cross-section = { git = "https://github.com/Romainlg29/aeronautic" }
```

```rust
use aeronautic_radar_cross_section::{RadarCrossSection, from_gltf};

let jet = RadarCrossSection::parse(include_bytes!("jet.rcs"))?;
let (clean, x_band) = (jet.state("clean").unwrap(), jet.band("X").unwrap());
let look = jet.look(clean, x_band, from_gltf([0.0, 0.0, -1.0]));
let meters = look.detection_range_meters(20_000.0, 1.0);
```

It gives the same bits as the page for the same direction. Its `look` takes the file's own axes: `from_gltf` turns the vector
that the page's `look` takes into them.

## Common Mistakes

- **A direction in world space.** It is from the aircraft to the radar, in the aircraft's own frame: nose to -Z, +Y up.
- **No target in a frame.** `look` then makes a new object for each call. Pass one that you keep.
- **Asking `band("X")` each frame.** It searches by name. Ask once.
- **Averaging decibels.** `squareMeters` is a power: average it as it is.

- **Trusting a tiny number.** Below about 0.01 m² read it as "very small": gaps, rivets and what goes from edge to edge are left out.

## Completion

- The nose gives a smaller `squareMeters` than the side, on a fighter.
- `state` and `band` do not throw for the names the app uses.
