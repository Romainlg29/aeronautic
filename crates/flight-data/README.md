# aeronautic-flight-data

How an aircraft flies, read from a small `.flight` file worked out from its 3D model: what the
air pushes it with and turns it by, at any speed and angle, for any stick.

No dependencies and no `std`, only `alloc`. It only adds, multiplies and divides, so a server and
a page in WebAssembly work out the same flight, to the last bit.

```sh
cargo add aeronautic-flight-data
```

## Making a file

A command measures the aircraft's 3D model, a `.glb`, once and ahead of time. It is not on
crates.io, so run it from a clone of [the repository](https://github.com/Romainlg29/aeronautic/blob/main/crates/README.md). It
needs no GPU.

```sh
cargo run --release --bin flight-capture -- jet.glb --output jet.flight
```

## Reading it

```rust,no_run
use aeronautic_flight_data::{Air, Controls, FlightData};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let jet = FlightData::from_bytes(&std::fs::read("jet.flight")?)?;
    let air = Air {
        density_kilograms_per_cubic_meter: 1.225,
        speed_meters_per_second: 200.0,
        mach: 0.59,
        angle_of_attack_radians: 0.05,
        ..Air::default()
    };
    let push = jet.push(&air, &Controls { pitch: 0.2, ..Controls::default() });

    println!("{} N of lift, {} N m nose up", push.force[1], push.moment[0]);
    Ok(())
}
```

The thrust and the weight are yours to add. On a page,
[`@aeronautic/flight-model`](https://www.npmjs.com/package/@aeronautic/flight-model) reads the same file.

The physics, the checks and the limits are in the [design notes](https://github.com/Romainlg29/aeronautic/blob/main/docs/design/flight-capture.md).

MIT licensed. Part of [aeronautic](https://github.com/Romainlg29/aeronautic).
