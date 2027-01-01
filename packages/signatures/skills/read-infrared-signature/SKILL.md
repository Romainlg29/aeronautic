---
name: read-infrared-signature
description: >
  Use when an app or game should know how visible an aircraft is to a heat seeker or an infrared camera: capturing an
  .infrared file from a 3D model with the infrared-capture command, reading it in the browser or in Rust, watts per steradian
  from any side at any throttle, reheat, detection range, or whether a decoy flare outshines the aircraft.
metadata:
  purpose: "Documents the infrared-capture command, and readInfraredSignature, InfraredSignature.look and radiance, infraredHeat and infraredDetectionRangeMeters from @aeronautic/signatures."
  type: core
  library: "@aeronautic/signatures"
  library_version: "1.0.0-beta.0"
sources:
  - "Romainlg29/aeronautic:crates/README.md"
  - "Romainlg29/aeronautic:crates/infrared-capture/src/main.rs"
  - "Romainlg29/aeronautic:crates/infrared-signature/src/lib.rs"
  - "Romainlg29/aeronautic:packages/signatures/src/infrared/readInfraredSignature.ts"
  - "Romainlg29/aeronautic:packages/signatures/src/infrared/InfraredSignature.ts"
  - "Romainlg29/aeronautic:packages/signatures/src/infrared/infraredHeat.ts"
  - "Romainlg29/aeronautic:packages/signatures/src/infrared/infraredLook.ts"
---

# Read an infrared signature

An `.infrared` file says how large an aircraft's skin, nozzles and exhaust are from any side. The repository's
`infrared-capture` command writes it from a 3D model. `readInfraredSignature` reads it on the page and gives how brightly the
aircraft shines, for the throttle, the speed and the altitude it has now. The seeker's own logic is the app's.

## Setup

```sh
pnpm add @aeronautic/signatures@beta @aeronautic/core@beta three@~0.188
```

```ts
import { type Flight } from "@aeronautic/core";
import {
  infraredDetectionRangeMeters,
  infraredHeat,
  readInfraredSignature,
} from "@aeronautic/signatures";
import { type Object3D, Vector3 } from "three";

// Once for every aircraft of its kind
const response = await fetch("/jet.infrared");
const jet = readInfraredSignature(await response.arrayBuffer());

// The same engine as its <Afterburner>
const engine = { dryTemperatureKelvin: 750, exitTemperatureKelvin: 1500 };

declare const flight: Flight;

const source = {
  state: jet.state("clean"),
  band: jet.band("MWIR"),
  heat: infraredHeat(flight.values, engine),
};
const toSeeker = new Vector3();
const look = jet.look(source, toSeeker.set(0, 0, 1));

export const isFound = (aircraft: Object3D, seeker: Vector3): boolean => {
  const meters = seeker.distanceTo(aircraft.position);

  // Once a frame, however many seekers look
  infraredHeat(flight.values, engine, source.heat);

  // The seeker's place in the aircraft's own frame, nose to -Z
  aircraft.worldToLocal(toSeeker.copy(seeker));
  jet.look(source, toSeeker, look);

  // A seeker that finds 100 W/sr at 5 km
  return (
    meters < infraredDetectionRangeMeters(look.wattsPerSteradian, 5_000, 100)
  );
};
```

## Core Patterns

### Capture the file

In a clone of the aeronautic repository, with Rust. It needs no GPU and takes seconds:

```sh
cargo run --release --bin infrared-capture -- jet.glb --output jet.infrared --play ANIM_Gear_Retract=1
cargo run -p aeronautic-infrared-signature --example show_infrared -- jet.infrared
```

The second prints W/sr all round, on dry thrust and on reheat, to check it. For the first:

- `--engine NODE` is where an exhaust leaves, at the middle of the nozzle's exit. Without it, the nodes whose extras have
  `fx_kind: exhaust`. The nozzle is measured there, or given with `--nozzle-radius`, on dry thrust.
- `--band` is `SWIR`, `MWIR`, `LWIR`, or a name and micrometres as `flare:1.8-2.6`. All three by default.
- `--dry 750,1` and `--reheat 1500,1.45` are the exhaust's kelvin and Mach number. They shape the plume.
- `--emissivity '*Chrome*=0.1'` is how well a material shines, and `--skin-emissivity` the rest.
- `--play`, `--without`, `--states`, `--forward`, `--up` and `--both-sides` are as `radar-capture`'s. Uneven sides are found
  and measured by themselves here too.

### Compare it with a flare

`radiance(band, kelvin)` is a blackbody's in the same band, and a flare's flame is one of `radiusMeters`:

```ts
import type { InfraredSignature } from "@aeronautic/signatures";
import { type Countermeasures, FLARE } from "@aeronautic/countermeasures";

const { emissivity, temperatureKelvin } = FLARE.mju7;

export const brightestFlare = (
  jet: InfraredSignature,
  band: number,
  countermeasures: Countermeasures,
): number => {
  const radiance = emissivity * jet.radiance(band, temperatureKelvin);
  let brightest = 0;

  for (const { lit, radiusMeters } of countermeasures.flares) {
    const shines = lit ? radiance * Math.PI * radiusMeters ** 2 : 0;

    brightest = Math.max(brightest, shines);
  }

  return brightest;
};
```

### Read it in Rust

```toml
aeronautic-infrared-signature = { git = "https://github.com/Romainlg29/aeronautic" }
```

```rust
use aeronautic_infrared_signature::{Engine, Flying, InfraredSignature, from_gltf};

let jet = InfraredSignature::parse(include_bytes!("jet.infrared"))?;
let (clean, middle) = (jet.state("clean").unwrap(), jet.band("MWIR").unwrap());
let flying = Flying { mach: 0.9, air_kelvin: 255.7, pressure_ratio: 0.533, throttle: 1.1 };
let look = jet.look(clean, middle, from_gltf([0.0, 0.0, 1.0]), &flying.heat(&Engine::default()));
let meters = look.detection_range_meters(5_000.0, 100.0);
```

It gives the same bits as the page for the same direction, flight and throttle.

## Common Mistakes

- **A direction in world space.** It is from the aircraft to the seeker, in the aircraft's own frame: nose to -Z, +Y up.
- **Calling `infraredHeat` for each seeker.** It is the aircraft's, the same whoever looks: once a frame.
- **No target in a frame.** `look` and `infraredHeat` then make a new object for each call. Pass ones that you keep.
- **Passing the `Flight`.** `infraredHeat` takes its `values`.
- **Comparing two bands.** A flare's intensity and the aircraft's have to be in the same one: use `radiance` for the flare.
- **Taking it as measured.** It is right in how it changes, and within a factor of two or three in how much. The air between
  is not in it.

## Completion

- The tail gives a larger `wattsPerSteradian` than the nose in `MWIR`, and full reheat more than dry thrust.
- `state` and `band` do not throw for the names the app uses.
