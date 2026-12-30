# The capture tools

Programs in Rust that measure an aircraft's 3D model once, ahead of time, and write a small
file that an app reads while it runs. They are not on crates.io: build them here, or
depend on the readers by git.

| Crate                 | What it is                                                                  |
| --------------------- | --------------------------------------------------------------------------- |
| `airframe`            | Shared: a `.glb` read, posed and turned into triangles, and a GPU to use    |
| `radar-capture`       | The command `radar-capture`: a radar cross-section from a model, on the GPU |
| `radar-cross-section` | Reads its `.rcs` files. No copies, also as WebAssembly                      |
| `infrared-capture`    | The command `infrared-capture`: how brightly a model shines in the infrared |
| `infrared-signature`  | Reads its `.infrared` files. No copies, also as WebAssembly                 |
| `signature`           | What the two readers share: the aircraft's frame and the map of directions  |
| `visual-capture`      | The command `visual-capture`: how a model looks to the eye, in any light    |
| `visual-signature`    | Reads its `.visual` files. No copies, also as WebAssembly                   |
| `shape-capture`       | The command `shape-capture`: the wing, body and engines, for the effects    |
| `shape`               | Reads its `.shape` files in Rust. No dependencies                           |
| `flight-capture`      | The command `flight-capture`: how an aircraft flies, from its model         |
| `flight-data`         | Reads its `.flight` files. No dependencies nor `std`, also as WebAssembly   |

A page needs no WebAssembly: `@aeronautic/signatures` reads `.rcs` files with
`readRadarCrossSection`, `.infrared` files with `readInfraredSignature` and `.visual` files
with `readVisualSignature`, `@aeronautic/core` reads `.shape` files with `readCapture`, and
`@aeronautic/flight-model` reads `.flight` files with `readFlightData`, all in TypeScript. The
readers here compile for `wasm32-unknown-unknown`, for an app whose own code is Rust, but have
no JavaScript bindings.
The commands do not run in a page.

## Radar cross-section

```sh
cargo run --release --bin radar-capture -- jet.glb --output jet.rcs \
  --band X --play ANIM_Gear_Retract=1 --absorb 'Airframe_RAM*=10'
cargo run --example show -- jet.rcs
```

`--play` poses the model by its clips, `--without` leaves nodes out, and `--absorb` says
how many decibels a material swallows. `--help` has the rest. The nose points to -z and up
is +y, unless `--forward` and `--up` say otherwise.

One file can have several states of the aircraft. `--states states.json` takes a list,
whose models are found from its own folder:

```json
[
  { "name": "clean" },
  { "name": "bay open", "play": { "ANIM_Bay_Open": 1 } },
  {
    "name": "pylons",
    "attach": [
      { "to": "HP_Wing_L_01", "model": "stores.glb", "node": "STORE_Pylon" },
      { "to": "HP_Wing_R_01", "model": "stores.glb", "node": "STORE_Pylon" }
    ]
  }
]
```

What hangs from something else comes after it in the list. Where several nodes share a
name, as the hook of each pylon does, put a node above it first:
`"to": "HP_Wing_L_01/HP_Pylon_C"` is the hook somewhere below that hardpoint. A part has to
be in its model's scene, as nothing else of a file is read. Every state is checked before
the first is measured, so a misspelt name stops the capture at once.

The right side is taken to be as the left, as long as it looks it. A state whose sides differ,
as with a missile under one wing only, is told by itself and measured on both: it takes twice
as long, and the file is twice as large for all of its states. `--both-sides` does so for every
state, for differences too small to be told: under 2 cm deep, or 0.06 m² in all.

A state is kept in a folder next to the output, as `jet.rcs.finished`, once it is measured.
If the capture stops, as when the GPU fails, run the same command again: it goes on from the
last finished state, and the file comes out the same. States whose shape has changed since
are measured again, and all are with other options or a tool that was built anew. The folder
is removed once the file is written.

In an app, in Cargo.toml:

```toml
aeronautic-radar-cross-section = { git = "https://github.com/Romainlg29/aeronautic" }
```

```rust
use aeronautic_radar_cross_section::{RadarCrossSection, from_gltf};

static JET: &[u8] = include_bytes!("jet.rcs");

let jet = RadarCrossSection::parse(JET)?;
// Ask for the numbers once and keep them
let (clean, x_band) = (jet.state("clean").unwrap(), jet.band("X").unwrap());

// The way from the jet to the radar, turned into the jet's own frame. Any length
let look = jet.look(clean, x_band, from_gltf(to_radar_in_jet_frame));

// How far a radar sees it that finds 1 m² at 20 km
let meters = look.detection_range_meters(20_000.0, 1.0);
```

`look.square_meters` is the mean, and `look.flicker(normal)` one scan of it. The physics,
the checks and the limits are in
[docs/design/radar-cross-section.md](../docs/design/radar-cross-section.md).

Without a GPU, a software Vulkan does (on Debian, `mesa-vulkan-drivers`), slowly: pass
`--side 33 --views 1`.

## Infrared signature

```sh
cargo run --release --bin infrared-capture -- jet.glb --output jet.infrared \
  --play ANIM_Gear_Retract=1
cargo run -p aeronautic-infrared-signature --example show_infrared -- jet.infrared
```

It needs no GPU and takes about 20 seconds. `--states` takes the same list as
`radar-capture`'s, uneven sides are told in the same way, and `--help` has the rest. The file holds how large the skin, the nozzles
and the exhaust are from each side, so one serves any throttle, speed and altitude. In an app:

```toml
aeronautic-infrared-signature = { git = "https://github.com/Romainlg29/aeronautic" }
```

```rust
use aeronautic_infrared_signature::{Engine, Flying, InfraredSignature, from_gltf};

let jet = InfraredSignature::parse(include_bytes!("jet.infrared"))?;
let (clean, middle) = (jet.state("clean").unwrap(), jet.band("MWIR").unwrap());
let heat = flying.heat(&Engine::default());

// Watts per steradian toward a seeker, and how far one sees it that finds 100 W/sr at 5 km
let look = jet.look(clean, middle, from_gltf(to_seeker_in_jet_frame), &heat);
let meters = look.detection_range_meters(5_000.0, 100.0);
```

`flying` is a `Flying`: the Mach number, the air's temperature and pressure, and the
throttle. The physics, the checks and the limits are in
[docs/design/infrared-signature.md](../docs/design/infrared-signature.md).

## Visual signature

```sh
cargo run --release --bin visual-capture -- jet.glb --output jet.visual \
  --play ANIM_Gear_Retract=1 --paint 'Airframe_*=0.3'
cargo run -p aeronautic-visual-signature --example show_visual -- jet.visual
```

It needs no GPU and takes about 7 seconds. `--paint` says how much light a material sends
back, 0 for black to 1 for white: without it, its color's, and 0.25 where a texture has the
color, as textures are not read. `--states` takes the same list as `radar-capture`'s, and
`--help` has the rest. The file holds how light comes back and not how bright it is, so one
serves any sun, sky and haze. In an app:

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

`look.search_rate(&eye, meters)` is how often a pilot who scans the sky would find it, per
second. The physics, the checks and the limits are in
[docs/design/visual-signature.md](../docs/design/visual-signature.md).

## Shape

```sh
cargo run --release --bin shape-capture -- jet.glb --output jet.shape \
  --play ANIM_Gear_Retract=1 --without 'PYLON_*'
cargo run --release --bin shape-capture -- jet.shape
```

The second prints what a file holds. A page reads it with `readCapture` of
`@aeronautic/core`, for the wing vapor and the contrails: see the docs' guide,
Captured shapes. In Rust:

```rust
let shape = aeronautic_shape::Shape::from_bytes(include_bytes!("jet.shape"))?;

println!("{} m across", shape.dials.span_meters);
```

The format, the measurements and their limits are in
[docs/design/shape-capture.md](../docs/design/shape-capture.md).

## Flight

```sh
cargo run --release --bin flight-capture -- jet.glb --play ANIM_Gear_Retract=1 --without 'PYLON_*'
cargo run --release --bin flight-capture -- jet.flight
```

It needs no GPU and takes about 3 seconds. The gear is measured too, and `--states` takes the same list as
`radar-capture`'s, for stores and open bays: `jet.carrying` adds up what is on, and a state's `"massKilograms": 230` is what it weighs. The second line prints what the file holds, and `--help` has the rest. In an app:

```toml
aeronautic-flight-data = { git = "https://github.com/Romainlg29/aeronautic" }
```

```rust
use aeronautic_flight_data::{Air, Controls, FlightData};

let jet = FlightData::from_bytes(include_bytes!("jet.flight"))?;

// Newtons right, up and aft, and newton metres nose up, nose left and right wing up
let push = jet.push(&air, &controls);
```

The thrust and the weight are the app's to add; `carried.mass_kilograms()` and its two neighbours are what the stores add to it. On a page, `readFlightData` of `@aeronautic/flight-model` reads the same
file. The physics, the checks and the limits are in [docs/design/flight-capture.md](../docs/design/flight-capture.md).
