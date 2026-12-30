---
name: read-visual-signature
description: >
  Use when an app or game should know whether a person or an AI pilot can see an aircraft: capturing a .visual file from a 3D
  model with the visual-capture command, reading it in the browser or in Rust, visual detection range from any side, by sun,
  sky, dusk or haze, contrast against the background, or how soon a pilot who scans the sky notices it.
metadata:
  purpose: "Documents the visual-capture command, and readVisualSignature, VisualSignature.look, visualLight, isVisible, visualDetectionRangeMeters, visualSearchRate and visualContrast from @aeronautic/signatures."
  type: core
  library: "@aeronautic/signatures"
  library_version: "1.0.0-beta.0"
sources:
  - "Romainlg29/aeronautic:crates/README.md"
  - "Romainlg29/aeronautic:crates/visual-capture/src/main.rs"
  - "Romainlg29/aeronautic:crates/visual-signature/src/lib.rs"
  - "Romainlg29/aeronautic:packages/signatures/src/visual/readVisualSignature.ts"
  - "Romainlg29/aeronautic:packages/signatures/src/visual/VisualSignature.ts"
  - "Romainlg29/aeronautic:packages/signatures/src/visual/visualLight.ts"
  - "Romainlg29/aeronautic:packages/signatures/src/visual/visualLook.ts"
  - "Romainlg29/aeronautic:packages/signatures/src/visual/visualEye.ts"
---

# Read a visual signature

A `.visual` file says how large an aircraft is from any side and how it sends light back. The repository's `visual-capture`
command writes it from a 3D model. `readVisualSignature` reads it on the page and gives how far away the eye sees the aircraft,
in the light and the haze it flies in now.

## Setup

```sh
pnpm add @aeronautic/signatures@beta @aeronautic/core@beta three@~0.187
```

```ts
import {
  isVisible,
  readVisualSignature,
  visualLight,
} from "@aeronautic/signatures";
import { type Object3D, Quaternion, Vector3 } from "three";

// Once for every aircraft of its kind
const response = await fetch("/jet.visual");
const jet = readVisualSignature(await response.arrayBuffer());

// Both in the aircraft's own frame, nose to -Z
const surroundings = {
  toSun: new Vector3(0, 1, 0),
  up: new Vector3(0, 1, 0),
  sunLux: 100_000,
  skyNits: 5_000,
  groundNits: 3_000,
};
const source = {
  state: jet.state("clean"),
  light: visualLight(surroundings),
};
const eye = { visibilityMeters: 30_000 };
const toWorld = new Quaternion();
const toEye = new Vector3();
const look = jet.look(source, toEye.set(0, 0, 1));

// Once a frame, however many look
export const light = (aircraft: Object3D, toSun: Vector3) => {
  aircraft.getWorldQuaternion(toWorld).invert();
  surroundings.toSun.copy(toSun).applyQuaternion(toWorld);
  surroundings.up.set(0, 1, 0).applyQuaternion(toWorld);
  visualLight(surroundings, source.light);
};

// For each that looks
export const isSeen = (aircraft: Object3D, viewer: Vector3): boolean => {
  const meters = viewer.distanceTo(aircraft.position);
  const isAbove = viewer.y > aircraft.position.y;

  // From above, the ground is behind it
  source.light.backgroundNits = isAbove
    ? surroundings.groundNits
    : surroundings.skyNits;

  aircraft.worldToLocal(toEye.copy(viewer));
  jet.look(source, toEye, look);

  return isVisible(look, eye, meters);
};
```

## Core Patterns

### Capture the file

In a clone of the aeronautic repository, with Rust. It needs no GPU and takes seconds:

```sh
cargo run --release --bin visual-capture -- jet.glb --output jet.visual \
  --play ANIM_Gear_Retract=1 --paint 'Airframe_*=0.3'
cargo run -p aeronautic-visual-signature --example show_visual -- jet.visual
```

The second prints the outline, the contrast and the range all round, to check it. For the first:

- `--paint 'Airframe_*=0.3'` is how much light a material sends back, 0 for black to 1 for white. Without it a material has its
  color's, and `--reflectance` (0.25) where a texture has the color. The command names those it guessed.
- `--play`, `--without`, `--attach`, `--states`, `--forward`, `--up` and `--both-sides` are as `radar-capture`'s.

### Say what light there is

| Light         | `sunLux` | `skyNits` | `groundNits` |
| ------------- | -------- | --------- | ------------ |
| Clear, sun up | 100,000  | 5,000     | 3,000        |
| Overcast      | 0        | 3,000     | 500          |
| Dusk          | 0        | 0.1       | 0.01         |
| Full moon     | 0.2      | 0.01      | 0.005        |
| Starlight     | 0        | 0.0005    | 0.0001       |

The last two columns are in cd/m². `backgroundNits` is what is behind the aircraft where the eye looks, the sky's by default.
For a lamp, add its candelas toward the eye to `look.candelas` before asking for the range.

### Let an AI pilot notice it

`isVisible` is for someone who looks straight at it. A pilot who scans the sky finds it by chance, the sooner the larger it is:

```ts
import {
  type VisualEye,
  visualSearchRate,
  type VisualLook,
} from "@aeronautic/signatures";

export const isNoticed = (
  look: VisualLook,
  pilot: VisualEye,
  meters: number,
  deltaSeconds: number,
): boolean => {
  const rate = visualSearchRate(look, pilot, meters);

  return Math.random() < 1 - Math.exp(-rate * deltaSeconds);
};
```

`searchPerSteradianSecond` is 17,000 by default, a pilot who expects nothing. Pass 140,000 for one who was told where to look.

### Read it in Rust

```toml
aeronautic-visual-signature = { git = "https://github.com/Romainlg29/aeronautic" }
```

```rust
use aeronautic_visual_signature::{Eye, Surroundings, VisualSignature, from_gltf};

let jet = VisualSignature::parse(include_bytes!("jet.visual"))?;
let clean = jet.state("clean").unwrap();
let light = Surroundings { to_sun: from_gltf([0.3, 1.0, 0.2]), ..Surroundings::default() }.light();
let look = jet.look(clean, from_gltf([0.0, 0.0, -1.0]), &light);
let eye = Eye { visibility_meters: 30_000.0, ..Eye::default() };

let is_seen = look.is_seen_from(&eye, 8_000.0);
let meters = look.detection_range_meters(&eye);
```

It gives the same bits as the page for the same direction, light and visibility.

## Common Mistakes

- **A direction in world space.** `toward`, `toSun` and `up` are in the aircraft's own frame: nose to -Z, +Y up. When it rolls,
  `toSun` and `up` change.
- **Calling `visualLight` for each viewer.** It is the aircraft's, the same whoever looks: once a frame. Only `backgroundNits`
  is the viewer's.
- **Asking for the range to compare it with a distance.** `isVisible` costs less.
- **No target in a frame.** `look` and `visualLight` then make a new object for each call. Pass ones that you keep.
- **The sky behind an aircraft seen from above.** Set `backgroundNits` to the ground's.
- **Taking it as measured.** A range is right within a factor of about 1.5. Glints of the sun, contrails and smoke are not in it.

## Completion

- Seen from below against the sky, `visualContrast` is below 0 and the range is longer than from ahead.
- A smaller `visibilityMeters` gives a shorter range.
- `state` does not throw for the names the app uses.
