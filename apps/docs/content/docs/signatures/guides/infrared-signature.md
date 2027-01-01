---
title: Infrared signature
description: "Read how brightly an aircraft shines in the infrared, from any side and at any throttle, and compare it with its flares."
---

The `infrared-capture` command measures how large an aircraft's skin, nozzles
and exhaust are from every side of its 3D model, once, and writes it to an
`.infrared` file of some 20 kB. `readInfraredSignature` reads that file on the
page, and works out how brightly the aircraft shines as it flies now.

See it on the docs' fighter, from every side, in the
[live example](../../examples/signatures/).

## Capture

The command is in the repository, and needs [Rust](https://rustup.rs) but no
GPU. It takes seconds:

```sh
cargo run --release --bin infrared-capture -- jet.glb --output jet.infrared \
  --play ANIM_Gear_Retract=1
```

It has three bands: `SWIR` (1.9 to 2.9 µm), `MWIR` (3 to 5 µm) and `LWIR` (8 to
12 µm). `--band flare:1.8-2.6` asks for one of your own. The engines are the
nodes whose extras have `fx_kind: exhaust`, or those you name with `--engine`.
The
[tools' README](https://github.com/Romainlg29/aeronautic/blob/main/crates/README.md)
has the rest, and the
[design notes](https://github.com/Romainlg29/aeronautic/blob/main/docs/design/infrared-signature.md)
say how it is measured and how far to trust it.

## Look it up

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

`toSeeker` is in the aircraft's own frame: nose to -Z and +Y up. It may have any
length but zero. Pass your own `heat` and `look`, as here, and a frame allocates
nothing.

A look has `wattsPerSteradian`, and what of it is the skin's, the engine's and
the plume's. It is at the aircraft: the air between takes its part, which is
yours to add.

## Against its flares

`radiance(band, kelvin)` is how brightly a blackbody shines in the same band.
A flare's flame is one of `radiusMeters`:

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

Compare it with the aircraft's `wattsPerSteradian`. From behind on dry thrust a
flare outshines a fighter several times; with the burner lit, about twice.
What the seeker makes of that is your game's.

## How hot it is

`infraredHeat` works the temperatures out from the flight: the skin by its Mach
number, the engine and the exhaust by the throttle. Each is a plain number in
kelvin that you can write over, for an engine that is out, say.

`backgroundKelvin` is what is behind the aircraft, by default as warm as the air
around it. Seen from below against a clear sky it is much colder, and the skin
stands out more. That matters in `LWIR`.

## With a server in Rust

The crate `aeronautic-infrared-signature` reads the same file, and gives the same
bits as the page for the same direction, flight and throttle.
