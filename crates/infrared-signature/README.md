# aeronautic-infrared-signature

How brightly an aircraft shines in the infrared, from any side, read from a small `.infrared` file
worked out from its 3D model. One file serves any throttle, speed and altitude.

The file is read where it lies: nothing is unpacked, copied or allocated, and a lookup costs
nanoseconds. A server and a page in WebAssembly get the same bits.

```sh
cargo add aeronautic-infrared-signature
```

## Making a file

A command measures the aircraft's 3D model, a `.glb`, once and ahead of time. It is not on
crates.io, so run it from a clone of [the repository](https://github.com/Romainlg29/aeronautic/blob/main/crates/README.md). It
needs no GPU.

```sh
cargo run --release --bin infrared-capture -- jet.glb --output jet.infrared
```

## Reading it

```rust,no_run
use aeronautic_infrared_signature::{Engine, Flying, InfraredSignature, from_gltf};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let bytes = std::fs::read("jet.infrared")?;
    let jet = InfraredSignature::parse(&bytes)?;
    let state = jet.state("clean").ok_or("no such state")?;
    let band = jet.band("MWIR").ok_or("no such band")?;

    // Full reheat at Mach 0.9 and 5 km
    let flying = Flying { mach: 0.9, air_kelvin: 255.7, pressure_ratio: 0.533, throttle: 1.1 };
    let heat = flying.heat(&Engine::default());

    // From the jet to the seeker, in the jet's own frame, of any length: here from behind
    let look = jet.look(state, band, from_gltf([0.0, 0.0, 1.0]), &heat);

    // How far a seeker sees it that finds 100 W/sr at 5 km
    println!("{} m", look.detection_range_meters(5_000.0, 100.0));
    Ok(())
}
```

`look` also says how much of it is the skin's, the engines' and the exhaust's.

The physics, the checks and the limits are in the [design notes](https://github.com/Romainlg29/aeronautic/blob/main/docs/design/infrared-signature.md).

MIT licensed. Part of [aeronautic](https://github.com/Romainlg29/aeronautic).
