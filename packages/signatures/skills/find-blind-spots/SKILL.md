---
name: find-blind-spots
description: >
  Use when an app or game should know what an aircraft cannot see because its own airframe is in the way: a pilot's view from
  the cockpit, radar or missile warning coverage, an attack from a blind spot, capturing a .blind file from a 3D model with
  the blind-spot-capture command, and reading it in the browser or in Rust.
metadata:
  purpose: "Documents the blind-spot-capture command and its sensors file, and readBlindSpots, BlindSpots.sees and BlindSpots.clearFraction from @aeronautic/signatures."
  type: core
  library: "@aeronautic/signatures"
  library_version: "1.0.0-beta.0"
sources:
  - "Romainlg29/aeronautic:crates/README.md"
  - "Romainlg29/aeronautic:crates/blind-spot-capture/src/main.rs"
  - "Romainlg29/aeronautic:crates/blind-spot-capture/src/sensors.rs"
  - "Romainlg29/aeronautic:crates/blind-spots/src/lib.rs"
  - "Romainlg29/aeronautic:packages/signatures/src/blindSpots/readBlindSpots.ts"
  - "Romainlg29/aeronautic:packages/signatures/src/blindSpots/BlindSpots.ts"
---

# Find an aircraft's blind spots

A `.blind` file says what the pilot and each sensor see in every direction, and what the airframe hides from them. The
repository's `blind-spot-capture` command writes it from a 3D model, and `readBlindSpots` reads it on the page. No
WebAssembly is needed.

## Setup

```sh
pnpm add @aeronautic/signatures@beta @aeronautic/core@beta three@~0.187
```

```ts
import { readBlindSpots } from "@aeronautic/signatures";
import { type Object3D, Vector3 } from "three";

// Once for every aircraft of its kind
const response = await fetch("/jet.blind");
const jet = readBlindSpots(await response.arrayBuffer());
const [clean, pilot] = [jet.state("clean"), jet.sensor("pilot")];

const { placeMeters } = jet.sensors[pilot];
const toBandit = new Vector3();

export const isSeen = (aircraft: Object3D, bandit: Vector3): boolean => {
  // The bandit's place in the aircraft's own frame, nose to -Z, from the pilot
  aircraft.worldToLocal(toBandit.copy(bandit)).sub(placeMeters);

  return jet.sees(clean, pilot, toBandit);
};
```

## Core Patterns

### Capture the file

In a clone of the aeronautic repository, with Rust. It needs no GPU and takes about a second:

```sh
cargo run --release --bin blind-spot-capture -- jet.glb --output jet.blind \
  --play ANIM_Gear_Retract=1 --sensors sensors.json
cargo run -p aeronautic-blind-spots --example show_blind_spots -- jet.blind
```

The second draws what each sensor sees, to check it. `--play`, `--without`, `--forward`, `--up` and `--states` are as
`radar-capture`'s: see the `read-radar-cross-section` skill.

### Say who looks

`sensors.json`, with the names of your model's nodes and materials:

```json
[
  {
    "name": "pilot",
    "from": [
      { "node": "EYE", "offsetMeters": [-0.03, 0, 0] },
      { "node": "EYE", "offsetMeters": [0.03, 0, 0] }
    ],
    "through": ["Canopy_Glass*"]
  },
  {
    "name": "radar",
    "from": [
      { "node": "ARRAY", "toward": [0, 0, -1], "fieldOfViewDegrees": 120 }
    ],
    "through": ["Radome", "ARRAY"]
  }
]
```

- A sensor sees what any place in `from` does: list both eyes, places the head leans to, or all detectors of a warning.
- `toward` and `offsetMeters` are in the aircraft's axes: x right, y up, the nose to -z. Without `toward`, a sensor looks along
  its node's own -z. Without `fieldOfViewDegrees`, it looks all round.
- `through` is what it sees through, by the name of a part or a material. `*` stands for anything.
- Without `--sensors`, the model's extras say who looks: `vr_anchor: "seated_eye"` for `pilot`, and `sensor_type` with
  `fov_deg_hint` for the others.

### Attack from a blind spot

```ts
import type { BlindSpots } from "@aeronautic/signatures";
import { type Object3D, Vector3 } from "three";

const toAttacker = new Vector3();

export const isUnseen = (
  spots: BlindSpots,
  target: Object3D,
  attacker: Vector3,
): boolean => {
  target.worldToLocal(toAttacker.copy(attacker));

  // By the pilot and by every sensor, in state 0
  for (let sensor = 0; sensor < spots.sensors.length; sensor++) {
    if (spots.sees(0, sensor, toAttacker)) return false;
  }

  return true;
};
```

### Read it in Rust

```toml
aeronautic-blind-spots = { git = "https://github.com/Romainlg29/aeronautic" }
```

```rust
use aeronautic_blind_spots::{BlindSpots, from_gltf};

let jet = BlindSpots::parse(include_bytes!("jet.blind"))?;
let (clean, pilot) = (jet.state("clean").unwrap(), jet.sensor("pilot").unwrap());
let is_seen = jet.sees(clean, pilot, from_gltf([0.0, 0.0, -1.0]));
```

It gives the same bits as the page for the same direction.

## Common Mistakes

- **A direction in world space.** It is from the aircraft to what it looks at, in the aircraft's own frame: nose to -Z, +Y up.
- **The canopy's glass left out of `through`.** The pilot then sees nothing. The command warns, and names the part in the way.
- **A sensor inside the skin.** Move it out with `offsetMeters`, or name its window in `through`.
- **Taking `sees` for a detection.** It knows only the airframe and the field of view. Range, terrain and clouds are the app's.
- **Asking `sensor("pilot")` each frame.** It searches by name. Ask once.

## Completion

- The pilot sees straight up and over the nose, and not through the floor.
- The command prints no warning, and the parts it names are ones that are truly in the way.
- `state` and `sensor` do not throw for the names the app uses.
