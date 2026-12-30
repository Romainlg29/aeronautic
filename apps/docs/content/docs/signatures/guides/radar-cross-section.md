---
title: Radar cross-section
description: "Read how large an aircraft looks to a radar, from any side, from a file captured ahead of time."
---

The `radar-capture` command measures how large an aircraft looks to a radar
from its 3D model, once, and writes it to a `.rcs` file of a few kilobytes.
`readRadarCrossSection` reads that file on the page, in plain TypeScript.

See it on the docs' fighter, from every side, in the
[live example](../../examples/signatures/).

## Capture

The command is in the repository, and needs [Rust](https://rustup.rs) and a GPU:

```sh
cargo run --release --bin radar-capture -- jet.glb --output jet.rcs --band X
```

Everything is bare metal unless you name it: `--absorb 'Paint=10'` for a coat that
swallows 10 dB, `--glass 'Canopy=12'` for a pane of 12 mm that the radar sees
through, or `--skins skins.json` for either, layer by layer.

One file can have several bands, and several states of the aircraft, such as its
bay open. The
[tools' README](https://github.com/Romainlg29/aeronautic/blob/main/crates/README.md)
has every option, and the
[design notes](https://github.com/Romainlg29/aeronautic/blob/main/docs/design/radar-cross-section.md)
say how it is measured and how far to trust it.

A capture can take hours. If it stops on the way, as when the GPU fails, run the
same command again. It goes on from the last finished state, which it keeps in a
folder next to the output, such as `jet.rcs.finished`, until the file is
written. Other options, or a rebuilt command, start it over.

## Look it up

```ts
import {
  radarDetectionRangeMeters,
  type RadarLook,
  readRadarCrossSection,
} from "@aeronautic/signatures";
import { type Object3D, Vector3 } from "three";

// Once for every aircraft of its kind
const response = await fetch("/jet.rcs");
const jet = readRadarCrossSection(await response.arrayBuffer());
const [clean, xBand] = [jet.state("clean"), jet.band("X")];

const toRadar = new Vector3();
const look: RadarLook = { squareMeters: 0, fluctuation: 0 };

export const isFound = (aircraft: Object3D, radar: Vector3): boolean => {
  const meters = radar.distanceTo(aircraft.position);

  // The radar's place in the aircraft's own frame, nose to -Z
  aircraft.worldToLocal(toRadar.copy(radar));
  jet.look(clean, xBand, toRadar, look);

  // A radar that finds 1 m² at 20 km
  return meters < radarDetectionRangeMeters(look, 20_000, 1);
};
```

`toRadar` is in the aircraft's own frame: nose to -Z and +Y up, whichever way
the model faced when it was captured. It may have any length but zero.

`aircraft.position` is in world space only when its parent is the scene. Use
`getWorldPosition` otherwise.

Pass your own `look` in a frame, and nothing is allocated. Without one, each
call returns a new object.

## What it holds

| name          | what                                                            |
| ------------- | --------------------------------------------------------------- |
| `states`      | the names of the aircraft's states, such as `clean`             |
| `bands`       | each band's `name`, `leastGigahertz` and `greatestGigahertz`    |
| `state(name)` | a state's number, for `look`. A name it does not have throws    |
| `band(name)`  | a band's number, for `look`. A name it does not have throws     |
| `look(…)`     | the mean `squareMeters` from one side, and how much it flickers |

## Flicker

A real echo jumps from scan to scan. `radarFlickerSquareMeters(look, normal)`
is one scan, from a random number of a normal distribution. The mean over many
is `look.squareMeters`.

## With a server in Rust

The crate `aeronautic-radar-cross-section` reads the same file, and a lookup
gives the same bits there as on the page. A server and its players therefore
agree on who is seen. Both round what you pass to 32-bit floats, so send the
same direction to both.
