# aeronautic-shape

An aircraft's shape, read from a small `.shape` file measured on its 3D model: the wing station by
station, the body along its length and where the engines are.

No dependencies and no `std`, only `alloc`.

```sh
cargo add aeronautic-shape
```

## Making a file

A command measures the aircraft's 3D model, a `.glb`, once and ahead of time. It is not on
crates.io, so run it from a clone of [the repository](https://github.com/Romainlg29/aeronautic/blob/main/crates/README.md). It
needs a GPU, or a software Vulkan.

```sh
cargo run --release --bin shape-capture -- jet.glb --output jet.shape
```

## Reading it

```rust,no_run
use aeronautic_shape::Shape;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let jet = Shape::from_bytes(&std::fs::read("jet.shape")?)?;

    println!("{} m across, {} engines", jet.dials.span_meters, jet.engines.len());
    Ok(())
}
```

Lengths are metres: x aft, y up and z along the span. On a page,
[`@aeronautic/core`](https://www.npmjs.com/package/@aeronautic/core) reads the same file.

The physics, the checks and the limits are in the [design notes](https://github.com/Romainlg29/aeronautic/blob/main/docs/design/shape-capture.md).

MIT licensed. Part of [aeronautic](https://github.com/Romainlg29/aeronautic).
