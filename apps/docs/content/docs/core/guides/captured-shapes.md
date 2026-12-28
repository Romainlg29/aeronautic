---
title: Captured shapes
description: "Measure an aircraft's model once, on a GPU, and load its shape as a 2.5 kB file."
---

The wing vapor can measure the aircraft from its model on the page. When you
know the model ahead of time, let the `shape-capture` command measure it
instead. The page then does no measuring, and the wing's edges are found to
about a centimeter rather than to 13.

## Capture

The command is in the repository, and needs [Rust](https://rustup.rs) and a GPU:

```sh
cargo run --release --bin shape-capture -- jet.glb \
  --play ANIM_Gear_Retract=1 --without 'PYLON_*'
```

It writes `jet.shape` beside the model and prints what it found. Check the span
and where the wing leaves the body:

```txt
wing    span 14.00 m, root chord 9.04 m, tip chord 1.23 m, sweep 55.0°, from 1.11 m out
body    length 16.82 m, largest section 3.78 m²
second  none
engines [[7.00, 0.05, 0.75], [7.00, 0.05, -0.75]]
```

- `--play CLIP=1` poses the model by one of its clips. Raise the landing gear
  this way rather than leaving out its doors, which would leave holes.
- `--without NODE` and `--without-material NAME` leave out what isn't the shape
  the air flies round, such as pylons and stores. `*` stands for anything.
- `--forward` and `--up` say which way the model faces, by default `0,0,-1` and
  `0,1,0`.
- `--engine NODE` names where an exhaust leaves. By default, it is every node
  whose extras have `fx_kind: "exhaust"`.

Give it a `.shape` instead of a model, and it prints what the file holds.

## Load

```tsx
import { readCapture } from "@aeronautic/core";
import {
  WingVapor,
  WingVaporCapture,
  WingVaporDefaults,
} from "@aeronautic/wing-vapor/react";
import { ContrailEngine, Contrails } from "@aeronautic/contrails/react";

// Outside of any component: one file does for every aircraft of its kind
const capture = readCapture(
  await fetch("/jet.shape").then((response) => response.arrayBuffer()),
);

export const JetEffects = () => (
  <>
    <WingVapor relativeHumidity={0.9}>
      <WingVaporCapture measured={capture} />
      <WingVaporDefaults />
    </WingVapor>
    <Contrails spanMeters={capture.airframe.spanMeters}>
      {capture.engines.map((position) => (
        <ContrailEngine key={position.join()} position={position} />
      ))}
    </Contrails>
  </>
);
```

Without React, it is `new WingVapor({ capture })`.

[`<Damage capture={capture}>`](../../../damage/guides/trailing-damage/) has smoke
and fire follow the aircraft's skin, and
[`explode({ aircraft })`](../../../damage/guides/explosions/) sizes an explosion to
it.

The tables are read in place, so `readCapture` takes microseconds. Several
aircraft can share one capture.

## What it holds

| field      | what                                                                              |
| ---------- | --------------------------------------------------------------------------------- |
| `airframe` | the straight wing and the round body that fit best                                |
| `shape`    | the wing at 64 stations: its edges, thickness and loading, and a canard or a tail |
| `body`     | the body at 64 stations: its cross-section's area, half width, bottom and top     |
| `engines`  | where each exhaust leaves, in the model's frame                                   |
| `frame`    | which way the airframe faced on the model                                         |
| `source`   | a hash of the model's file, to notice that the model has changed since            |

A file of another version is refused, not misread. In Rust, the crate
`aeronautic-shape` reads the same file, with no dependencies.
