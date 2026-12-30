---
title: Visual signature
description: "Read how far away the eye sees an aircraft, from any side, in any light and haze, and how soon a pilot notices it."
---

The `visual-capture` command measures how large an aircraft is from every side of
its 3D model, and how it sends light back, once, and writes it to a `.visual`
file of some 11 kB. `readVisualSignature` reads that file on the page, and says
from how far away the aircraft is seen in the light and the haze it flies in now.

See it on the docs' fighter, from every side, in the
[live example](../../examples/signatures/).

## Capture

The command is in the repository, and needs [Rust](https://rustup.rs) but no
GPU. It takes seconds:

```sh
cargo run --release --bin visual-capture -- jet.glb --output jet.visual \
  --play ANIM_Gear_Retract=1 --paint 'Airframe_*=0.3'
```

`--paint` is how much light a material sends back, from 0 for black to 1 for
white. Without it a material has its color's, and 0.25 where a texture has the
color, as textures are not read. The command names those. The
[tools' README](https://github.com/Romainlg29/aeronautic/blob/main/crates/README.md)
has the rest, and the
[design notes](https://github.com/Romainlg29/aeronautic/blob/main/docs/design/visual-signature.md)
say how it is measured and how far to trust it.

## Look it up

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

All directions are in the aircraft's own frame: nose to -Z and +Y up. They may
have any length but zero. Pass your own `light` and `look`, as here, and a frame
allocates nothing.

`isVisible` is the cheapest to ask. `visualDetectionRangeMeters(look, eye)` is the
range itself, for a display.

A look has `squareMeters`, how large the outline is, and `candelas`, how much more
light it sends than what it hides: below 0 the aircraft is the darker one.
`visualContrast(look)` is the same over what is behind it.

## What light there is

All are numbers of yours. These are typical:

| Light         | `sunLux` | `skyNits` | `groundNits` |
| ------------- | -------- | --------- | ------------ |
| Clear, sun up | 100,000  | 5,000     | 3,000        |
| Overcast      | 0        | 3,000     | 500          |
| Dusk          | 0        | 0.1       | 0.01         |
| Full moon     | 0.2      | 0.01      | 0.005        |
| Starlight     | 0        | 0.0005    | 0.0001       |

The last two columns are in cd/m². `backgroundNits` is what is behind the aircraft
where the eye looks, the sky's by default.

A lamp is seen from much farther than the aircraft in the dark. Add what it sends
toward the eye, in candelas, to `look.candelas` before you ask for the range.

## Seen, or noticed

`isVisible` says that someone who looks straight at the aircraft sees it. A pilot
who scans the sky takes a while to find it: `visualSearchRate` is how often one
would, per second.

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

`searchPerSteradianSecond` is how well the pilot searches: 17,000 when nothing is
expected, as measured on private pilots, and 140,000 when a warning said where to
look.

## With a server in Rust

The crate `aeronautic-visual-signature` reads the same file, and gives the same
bits as the page for the same direction, light and visibility.
