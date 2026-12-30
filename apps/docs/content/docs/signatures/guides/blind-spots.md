---
title: Blind spots
description: "Read what an aircraft's own airframe hides from its pilot, its radar or its missile warning."
---

The `blind-spot-capture` command works out from a 3D model what the pilot, the
radar or the missile warning can't see because the aircraft itself is in the
way. It writes a `.blind` file, about 4 kB for each of them, and `readBlindSpots`
reads it on the page, in plain TypeScript.

## Capture

The command is in the repository, and needs [Rust](https://rustup.rs) but no
GPU. It takes about a second:

```sh
cargo run --release --bin blind-spot-capture -- jet.glb --output jet.blind \
  --play ANIM_Gear_Retract=1 --sensors sensors.json
```

`sensors.json` lists who looks, and from which node of the model:

```json
[
  {
    "name": "pilot",
    "from": [
      { "node": "EYE", "offsetMeters": [-0.03, 0, 0] },
      { "node": "EYE", "offsetMeters": [0.03, 0, 0] }
    ],
    "through": ["Canopy_Glass*"]
  },
  {
    "name": "missile warning",
    "from": [
      { "node": "WARN_L", "toward": [-1, 0, 0], "fieldOfViewDegrees": 110 },
      { "node": "WARN_R", "toward": [1, 0, 0], "fieldOfViewDegrees": 110 }
    ]
  }
]
```

A sensor sees what any of its places in `from` does. `through` names the parts
and materials it sees through, such as the canopy's glass or a radome. The
command prints how much each sensor sees and which parts are in its way, so a
forgotten canopy shows at once.

One file can have several states of the aircraft, as with its gear down or
missiles under its wings. The
[tools' README](https://github.com/Romainlg29/aeronautic/blob/main/crates/README.md)
has every option, and what a model's rig can say instead of `sensors.json`. The
[design notes](https://github.com/Romainlg29/aeronautic/blob/main/docs/design/blind-spots.md)
say how it works and how far to trust it.

## Look it up

```ts
import { readBlindSpots } from "@aeronautic/signatures";
import { type Object3D, Vector3 } from "three";

// Once for every aircraft of its kind
const response = await fetch("/jet.blind");
const jet = readBlindSpots(await response.arrayBuffer());
const [clean, pilot] = [jet.state("clean"), jet.sensor("pilot")];

const { placeMeters } = jet.sensors[pilot];
const toBandit = new Vector3();

export const isSeen = (aircraft: Object3D, bandit: Vector3): boolean => {
  // The bandit's place in the aircraft's own frame, nose to -Z, from the pilot
  aircraft.worldToLocal(toBandit.copy(bandit)).sub(placeMeters);

  return jet.sees(clean, pilot, toBandit);
};
```

`sees` is `false` where the airframe is in the way, and outside the sensor's
field of view. It knows nothing of the ground, the clouds or how far away
something is: combine it with your own checks, such as
[the radar's range](../radar-cross-section/).

Far away, `.sub(placeMeters)` changes nothing you would notice. It matters for a
wingman in close formation.

Turn it round to attack: ask the target's file about the way to you, and it says
whether you are in its blind spot.

## What it holds

| name               | what                                                                            |
| ------------------ | ------------------------------------------------------------------------------- |
| `states`           | the names of the aircraft's states, such as `clean`                             |
| `sensors`          | each sensor's `name`, and its `placeMeters` in the aircraft's own frame         |
| `state(name)`      | a state's number, for `sees`. A name it does not have throws                    |
| `sensor(name)`     | a sensor's number, for `sees`. A name it does not have throws                   |
| `sees(…)`          | whether a sensor sees in a direction                                            |
| `clearFraction(…)` | how much of about a degree around a direction is clear, from 0 to 1, for a fade |

## With a server in Rust

The crate `aeronautic-blind-spots` reads the same file, and a lookup gives the
same bits there as on the page. A server and its players therefore agree on who
is seen. Both round what you pass to 32-bit floats, so send the same direction
to both.
