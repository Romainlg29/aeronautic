# aeronautic-radar-cross-section

How large an aircraft looks to a radar, from any side, read from a small `.rcs` file worked out
from its 3D model.

The file is read where it lies: nothing is unpacked, copied or allocated, and a lookup costs
nanoseconds. A server and a page in WebAssembly get the same bits.

```sh
cargo add aeronautic-radar-cross-section
```

## Making a file

A command measures the aircraft's 3D model, a `.glb`, once and ahead of time. It is not on
crates.io, so run it from a clone of [the repository](https://github.com/Romainlg29/aeronautic/blob/main/crates/README.md). It
needs a GPU, or a software Vulkan.

```sh
cargo run --release --bin radar-capture -- jet.glb --output jet.rcs
```

## Reading it

```rust,no_run
use aeronautic_radar_cross_section::{RadarCrossSection, from_gltf};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let bytes = std::fs::read("jet.rcs")?;
    let jet = RadarCrossSection::parse(&bytes)?;

    // Ask for the numbers once and keep them
    let state = jet.state("clean").ok_or("no such state")?;
    let band = jet.band("X").ok_or("no such band")?;

    // From the jet to the radar, in the jet's own frame, of any length: here from ahead
    let look = jet.look(state, band, from_gltf([0.0, 0.0, -1.0]));

    // How far a radar sees it that finds 1 m² at 20 km
    println!("{} m", look.detection_range_meters(20_000.0, 1.0));
    Ok(())
}
```

`look.square_meters` is the mean, and `look.flicker(normal)` one scan of it.

The physics, the checks and the limits are in the [design notes](https://github.com/Romainlg29/aeronautic/blob/main/docs/design/radar-cross-section.md).

MIT licensed. Part of [aeronautic](https://github.com/Romainlg29/aeronautic).
