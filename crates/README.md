# The capture tools

Programs in Rust that measure an aircraft's 3D model once, ahead of time, and write a small
file that an app reads while it runs. They are not on crates.io: build them here, or
depend on the readers by git.

| Crate                 | What it is                                                                  |
| --------------------- | --------------------------------------------------------------------------- |
| `airframe`            | Shared: a `.glb` read, posed and turned into triangles, and a GPU to use    |
| `radar-capture`       | The command `radar-capture`: a radar cross-section from a model, on the GPU |
| `radar-cross-section` | Reads its `.rcs` files. No dependencies, no copies, also as WebAssembly     |
| `flight-capture`      | The command `flight-capture`: how an aircraft flies, from its model         |
| `flight-data`         | Reads its `.flight` files. No dependencies nor `std`, also as WebAssembly   |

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

## Flight

```sh
cargo run --release --bin flight-capture -- jet.glb --play ANIM_Gear_Retract=1 --without 'PYLON_*'
cargo run --release --bin flight-capture -- jet.flight
```

It needs no GPU and takes about 3 seconds. The second line prints what the file holds, and `--help` has the rest. In an app:

```toml
aeronautic-flight-data = { git = "https://github.com/Romainlg29/aeronautic" }
```

```rust
use aeronautic_flight_data::{Air, Controls, FlightData};

let jet = FlightData::from_bytes(include_bytes!("jet.flight"))?;

// Newtons right, up and aft, and newton metres nose up, nose left and right wing up
let push = jet.push(&air, &controls);
```

The thrust and the weight are the app's to add. On a page, `readFlightData` of `@aeronautic/flight-model` reads the same
file. The physics, the checks and the limits are in [docs/design/flight-capture.md](../docs/design/flight-capture.md).
