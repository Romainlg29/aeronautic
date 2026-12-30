---
title: What is hit
description: "Find which part of an aircraft a round or a missile's fragments reach, and what is behind it, so damage lands on the right system."
---

The `hit-map-capture` command puts an aircraft's 3D model into small cells, each
with the part that is in it, once, and writes them to a `.hitmap` file.
`readHitMap` reads that file on the page and finds what is hit from any place
and in any direction, without the model's triangles.

Shoot the docs' fighter in the [live example](../../examples/hit-map/).

## Capture

The command is in the repository, and needs [Rust](https://rustup.rs) but no
GPU. It takes a fraction of a second:

```sh
cargo run --release --bin hit-map-capture -- jet.glb --output jet.hitmap \
  --parts jet-parts.json --play ANIM_Gear_Retract=1
```

`jet-parts.json` lists the parts your game can damage, and which of the model's
nodes each has:

```json
[
  { "name": "cockpit", "nodes": ["CKPT_*", "HINGE_Canopy_C"] },
  { "name": "left wing", "nodes": ["AIRFRAME_Wing_L"] },
  {
    "name": "left engine",
    "nodes": ["ENG_Face_L", "NOZ_*_L"],
    "inside": [{ "least": [-1.15, -0.35, 1.8], "greatest": [-0.35, 0.4, 5.6] }]
  }
]
```

| field    | what it is                                                                                                     |
| -------- | -------------------------------------------------------------------------------------------------------------- |
| `nodes`  | Names, in which `*` stands for anything. What is below a node is its part's too, up to a node of another part. |
| `inside` | Solid boxes under the skin, for what is not modelled: a tank, an engine.                                       |
| `within` | A box: only what of the nodes is in it. For a model that is all one mesh.                                      |

Boxes are in the model's own frame, in meters. What no part names is the part
`airframe`. `--states` puts several states into one file, as with the gear up
and down. The
[tools' README](https://github.com/Romainlg29/aeronautic/blob/main/crates/README.md)
has the rest, and the
[design notes](https://github.com/Romainlg29/aeronautic/blob/main/docs/design/hit-map.md)
say how it works and how far to trust it.

## A round

`trace` takes where a round was and where it is now, in the model's own frame,
and gives the first part on its way:

```ts
import { type HitMapHit, readHitMap } from "@aeronautic/damage";
import { type Object3D, Vector3 } from "three";

// Once for every aircraft of its kind
const response = await fetch("/jet.hitmap");
const jet = readHitMap(await response.arrayBuffer());

const state = jet.state("clean");
const hit: HitMapHit = { part: 0, fraction: 0, position: new Vector3() };
const start = new Vector3();
const end = new Vector3();

export const partHit = (model: Object3D, from: Vector3, to: Vector3) => {
  model.worldToLocal(start.copy(from));
  model.worldToLocal(end.copy(to));

  return jet.trace({ state }, start, end, hit) ? jet.parts[hit.part] : null;
};
```

`hit.position` is where, within about a cell: 10 cm. In the group of the model it is a
[`<DamagePoint>`](../trailing-damage/)'s `position`. `stopRound` of
[`<Gunfire>`](../../../gunfire/) gives `from` and `to` for every round.

## What is behind it

The first part is nearly always the skin. Go on from there, `beyond` that part,
as deep as your round goes:

```ts
import type { HitMap, HitMapHit } from "@aeronautic/damage";
import type { Vector3 } from "three";

/** The part within so many meters behind a hit, along a unit direction. */
export const partBehind = (
  jet: HitMap,
  { part, position }: HitMapHit,
  direction: Vector3,
  meters: number,
) => {
  const end = position.clone().addScaledVector(direction, meters);
  const behind = jet.trace({ state: 0, beyond: part }, position, end);

  return behind && jet.parts[behind.part];
};
```

## A missile

`burst` says how many of a warhead's fragments reach each part, on
average, when they fly off evenly to all sides:

```ts
import type { HitMap } from "@aeronautic/damage";
import type { Vector3 } from "three";

export const fragmentsOnLeftEngine = (jet: HitMap, burst: Vector3) => {
  const hits = jet.burst({ state: 0, fragments: 2000, depthMeters: 1 }, burst);

  return hits[jet.part("left engine")];
};
```

`depthMeters` is how far a fragment goes on behind what it hits first. It counts
once for each part on that way, so the parts' numbers can add up to more than
the fragments that hit. Left out, a fragment stops at the first part, which is
nearly always the skin.

It follows some 256 ways rather than every fragment. Raise `rays` for steadier
numbers, and give another `seed`, from 0 to 1, to have two bursts at one place
differ. Fragments do not slow down, and every part is as easy to go through: how
much one does, and how deep it goes, are your game's.

`exposedSquareMeters({ state }, toward)` is how much of each part is seen from
far off in a direction. Over their sum, they are the odds of what a round from
there hits.

## What it costs

On the docs' fighter, of 221,000 triangles, on one core of a cloud machine: a
`trace` takes 0.5 µs and a `burst` 80 µs, or 115 µs a meter deep. Neither makes an object, given a
`target` or a `tally` of your own. The file is 101 kB for two states and 15 kB
compressed, so have your server compress it.

## With a server in Rust

The crate `aeronautic-hit-map` reads the same file, and finds the same hits as
the page to the last bit.
