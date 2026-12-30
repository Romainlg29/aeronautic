---
title: Captured aircraft
description: "Work out how a model flies ahead of time, and load it as a 64 kB file, on a page or in Rust."
---

`createAircraft` measures the model on the page. When you know the model ahead
of time, let the `flight-capture` command work out how it flies. The page then
measures nothing and doesn't need the model to fly it, and a server in Rust
flies the same aircraft by the same file.

It also has time for a better answer: it solves for the flow round the wing,
the fins and each control, slower and faster than sound.

## Capture

The command is in the repository and needs [Rust](https://rustup.rs):

```sh
cargo run --release --bin flight-capture -- jet.glb \
  --play ANIM_Gear_Retract=1 --without 'PYLON_*'
```

It takes about 3 seconds, writes `jet.flight` beside the model and prints what
it found. Check the span, the fins and the moving parts first:

```txt
part    Rudder Left, 0.82 m², turns 30°
part    Elevon Left, 2.75 m², turns 30°
wing    span 14.00 m, area 73.0 m², sweep 55.0°, 4.5 % thick
body    length 16.82 m, largest section 6.50 m²
fins    2, 3.63 m² each, leaning 39°
```

- `--play CLIP=1` poses the model by one of its clips. Raise the landing gear
  this way rather than leaving out its doors, which would leave holes.
- `--without NODE` and `--without-material NAME` leave out what the air doesn't
  fly round, such as pylons and stores. `*` stands for anything.
- `--forward` and `--up` say which way the model faces, by default `0,0,-1` and
  `0,1,0`. Give `buildAircraft` the same.
- `--centre-of-mass` is the model's origin by default.
- `--sharpness 0` is for a round leading edge, where a thin fighter's is 0.5, and `--friction 0.0026` for an
  airliner.
- `--inlet-area` is the air that the engines swallow, in square meters. It
  doesn't have to go round, so there is less drag past Mach 1. `--inlet-at` is
  how far aft of the model's origin it goes in.

### Gear, bays and stores

Raise the gear with a clip that has "gear" in its name, as above, and the
command also measures the gear's drag from its wheels, struts and doors.

List what else can be open or carried in a JSON file, and give it as
`--states states.json`:

```json
[
  { "name": "bay open", "play": { "ANIM_Bay_Open": 1 } },
  {
    "name": "left bomb",
    "massKilograms": 230,
    "attach": [
      { "to": "HP_Wing_L_01", "model": "stores.glb", "node": "STORE_Bomb" }
    ]
  }
]
```

Each is measured on its own, as what it adds to the clean aircraft. In flight
they add up in any combination, so capture each store once on each hardpoint.
`massKilograms` is what it weighs, which the model can't say: leave it out and it
weighs nothing. The drag of a piece depends on its name: call wheels and struts what they are.

To have it land on its belly and scrape its tail, capture its
[collision shape](../on-the-ground/#belly-tail-and-wing-tips) with the same options.

Give it a `.flight` instead of a model, and it prints what the file holds.

## Fly it

```tsx
import { buildAircraft, readFlightData } from "@aeronautic/flight-model";
import { FlightModel } from "@aeronautic/flight-model/react";

// Outside of any component: one file does for every aircraft of its kind
const data = readFlightData(
  await fetch("/jet.flight").then((response) => response.arrayBuffer()),
);
const aircraft = buildAircraft(data, {
  massKilograms: 20_000,
  engines: [{ settings: engine, at: [0, 0, 7] }],
});

<FlightModel aircraft={aircraft} input={() => pilot}>
  <primitive object={scene} />
</FlightModel>;
```

Say what it carries by the names in `states.json`, and how much of each, from 0
to 1:

```tsx
<FlightModel aircraft={aircraft} carried={{ "left bomb": 1, "bay open": 0.5 }}>
  <primitive object={scene} />
</FlightModel>
```

Without React, or to change it every frame while a bay opens, call
`flightModel.carry({ "bay open": 0.5 })`. The gear isn't in that list, because
it follows the `gear` input. Loads add drag, pull from where they hang, and
weigh what `states.json` said. So a bomb under one wing rolls the aircraft to its
side, and it climbs and turns better once it's dropped. `massKilograms` of
`buildAircraft` is the aircraft without them, and `flightModel.read("mass")` is
with.

Leading-edge flaps go down by themselves with the angle of attack and the flaps,
as `leadingEdgeFlaps` in `@aeronautic/controls` moves them.

Everything else is as for a measured aircraft: the engines, the limits, the
fly-by-wire and the worker. `leadingEdgeSharpness`, `skinFriction` and
`waveDragEfficiency` do nothing here, as the file already has them.

An aircraft without fins has only its drag rudders to turn its nose. Give it a
smaller slip, such as `limits: { sideslipRadians: 0.05 }`, or full pedal can
turn it round.

## Its vapor

`capturedLift(data)` gives the same file's lift to the vapor, so its trails are as
strong as the aircraft that flies, and its sheet sits where the wing is loaded,
the elevons' lift included:

```tsx
<WingVaporCapture measured={shape} lift={capturedLift(data)} />
```

`shape` is what `readCapture` reads from the
[captured shape](../../../core/guides/captured-shapes/). A file from an older
`flight-capture` still flies the same, and says nothing of where its lift is:
capture the model again for that.

## Its sonic boom

`data.boom` is how the model's volume and lift are spread along it, for
[its own sonic boom](../../../engine-sound/guides/the-sonic-boom/#from-its-real-shape):

```tsx
<EngineSoundBoom shape={data.boom} massKilograms={20_000} />
```

It is `null` for a file captured before version 3.

## The wind on it

`data.airflow` is what the wind makes noise on: the wing and the fins, the flaps, each
leg of the gear with its wheels, and what each state opens. It is for
[the wind's noise](../../../engine-sound/guides/the-wind/#from-its-real-shape) in a
flyby:

```tsx
<EngineSoundAirflow shape={data.airflow} open={{ "bay open": 1 }} />
```

It is `null` for a file from before that was measured: capture the model again.

## Its shake and its contrails

The same file tells the [camera's shake](../../../core/guides/camera-shake/) how
much a gust lifts the aircraft, and the
[contrails](../../../contrails/guides/airframes/) how hard its engines push:

```tsx
// Once, outside of any component
const drag = capturedDrag(data);

<CameraShake lift={drag} massKilograms={20_000} />
<Contrails drag={drag} massKilograms={20_000} />
```

`capturedDrag(data)` has the lift in it too, so it does for all three.

## In Rust

The crate `aeronautic-flight-data` reads the same file. It has no dependencies,
doesn't need `std`, and gives the same bits on a server and in WebAssembly:

```rust
use aeronautic_flight_data::{Air, Controls, FlightData};

let jet = FlightData::from_bytes(include_bytes!("jet.flight"))?;
let push = jet.push(
    &Air {
        density_kilograms_per_cubic_meter: 1.225,
        speed_meters_per_second: 200.0,
        mach: 0.59,
        angle_of_attack_radians: 0.05,
        ..Air::default()
    },
    &Controls { pitch: 0.2, ..Controls::default() },
);
```

Add up what it carries once, and again when that changes. Leading-edge flaps
follow by themselves unless `Controls::leading_edge_flaps` is set:

```rust
let carried = jet.carrying([("left bomb", 1.0), ("bay open", 0.5)])?;
let push = jet.push_carrying(&air, &controls, &carried);
```

`push.force` is in newtons, right, up and aft. `push.moment` is in newton
meters, nose up, nose left and right wing up. The thrust and the weight are
yours to add.

It is an estimate, not a wind tunnel. The design notes say
[what it was held against](https://github.com/Romainlg29/aeronautic/blob/main/docs/design/flight-capture.md).
