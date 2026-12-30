# How the hit map is captured

`crates/hit-map-capture` works out from an aircraft's 3D model which part of it a round or a fragment reaches.
`crates/hit-map` is the file it writes and the lookup, and `packages/damage/src/hitMap` the same lookup on a page. It says
what is hit. How much that hurts is the app's, and nothing here comes from a source on weapons.

## Cells, and not a table of directions

The radar's and the infrared's files answer by direction alone. A hit needs a place too: from the same side, a round can
reach the wing or the engine, and a missile that bursts at 5 m sees another aircraft than one at 50 m. A table by direction
and place would be large, and never have what is behind the skin.

So the file has the aircraft itself, in cubes of 10 cm, each with the number of a part. One walk through them answers
everything: a round, what is behind its hit, a burst's fragments, and what is seen from a direction. It was chosen over a
simplified mesh because it takes any model, open, doubled or crossing itself, costs about the same for each, holds solids
that are not modelled, and is short enough to write twice, in Rust and in TypeScript.

## From triangles to cells

A cell has a surface if one of the three lines through its middle, from side to side, crosses it. That is Laine's thin
voxelization: no walk that goes from cell to cell through their sides gets through, and it takes the fewest cells that hold.
Taking every cell that a triangle touches would make a wing two cells thicker. An edge between two triangles counts for both,
so that no line slips through.

Where several surfaces cross one cell, the nearest to its middle has it. Boxes given as `inside` fill only what is empty
then, so a box that reaches the skin does not cover it. One that sticks out of the skin is hit from outside:
the command prints how much of each part is seen, and says which are never.

## The walk

Amanatides and Woo's, twice: from brick to brick of 4 × 4 × 4 cells, and in those that have any, from cell to cell over the
64 bits of the brick. The times at which it crosses sides are worked out from the cell's number at each step rather than
added up, so they do not drift.

It uses 64-bit numbers, and only adds, multiplies, divides, compares and takes square roots, which IEEE 754 has round alike
everywhere. On 300,000 random ways through the fighter, a third of them `beyond` a part, and 9,000 bursts, half of them with a depth, none differed
in any bit between Rust and Node.

## A burst

The ways go through the sides of a cube around the burst, and only through the part of each side that has the grid behind it,
so that few miss, from near or from far, or from between the wing and the fin. Each counts for the solid angle it stands for. They are scattered by
Roberts's R2 sequence, which fills a square more evenly than random numbers and needs neither a table nor a sine.

With a depth, a fragment goes on behind its first hit for so many metres, and counts once for each part on the way, however
often it goes in and out of one: a cell of the skin can lie on both sides of an engine. Each further part is looked for from
the first hit on, past all those found. Going on from the last one would find the skin again wherever two parts meet. So a
burst 1 m deep costs about 1.4 times one that stops, and not a walk for every wall.

`exposedSquareMeters` is a burst from 10,000 lengths away, where the ways are as good as parallel.

## The file

Little endian; the table is in `crates/hit-map/src/parse.rs`. Bricks that are alike are kept once, over all the states, and
each state is a grid of their numbers. The fighter with its gear up is 55 kB, and 101 kB with its gear down as well; nearly all that is added is
that grid, mostly zeros, so both are 15 kB compressed with gzip. The Rust reader checks the whole file once, in 24 µs, and no
lookup can fail after that. The page's checks its lengths only.

## Checked

`crates/hit-map-capture/tests`. Every shape comes out a little larger than it is, and less so with smaller cells:

| What                                                       | Too large by |
| ---------------------------------------------------------- | ------------ |
| A sphere 4 m across, from three directions, cells of 10 cm | 3 % to 9 %   |
| The same, cells of 5 cm                                    | 2 % to 5 %   |
| The same, cells of 2.5 cm                                  | 1 % to 2 %   |
| A burst at its middle: every fragment hits                 | nothing      |
| A burst 2.5 to 40 m away from it, cells of 5 cm            | 1 % to 6 %   |

No way out of 20,000 got through a slanted sheet without thickness.

The fighter against its own 221,000 triangles, on 40,000 random ways, of which 16,820 hit one:

| Of those that hit a triangle           | 10 cm  | 5 cm   |
| -------------------------------------- | ------ | ------ |
| Hit the same part first                | 96.1 % | 98.0 % |
| Miss on the map                        | 0.0 %  | 0.0 %  |
| Hit on the map alone, over these       | 5.1 %  | 2.8 %  |
| Where, along the way, within two cells | 87.3 % | 87.5 % |

Both come from ways that graze a surface: they meet the corner of a cell first, most of all when they cross the cells
aslant. That is also where
the place is off by more than two cells along the way, though it is still within a cell of the surface.

## What it costs

One core of a cloud machine, the fighter, on ways that all cross the box around it:

|                      | Rust    | Node    |
| -------------------- | ------- | ------- |
| A way                | 0.32 µs | 0.50 µs |
| A burst of 256 or so | 67 µs   | 81 µs   |
| The same, 1 m deep   | 93 µs   | 115 µs  |

A way that misses the box costs next to nothing. In Node a `trace` allocates nothing when it is given a target, and a burst about
4 kB of numbers that V8 boxes. `cargo run --release -p aeronautic-hit-map --example time_hits -- jet.hitmap` times it.

## How far to trust it

- **Parts stand still.** A rudder is hit where it was captured. Capture a state for what moves far, as the gear or a bay.
- **What is thinner than a cell has a whole one.** An antenna or a pitot can be missing or a cell wide. `--cell 0.05` halves
  that, for five times the file.
- **Nothing says how hard a part is to go through.** `beyond` goes on to the next part and a burst's depth is one
  number for all of them. The app decides how deep.
- **It has no way a surface faces.** For sparks that fly off it, take the round's own way back, or the captured shape's skin.

## Sources

- S. Laine, "A Topological Approach to Voxelization", Computer Graphics Forum 32 (4), 2013.
- J. Amanatides and A. Woo, "A Fast Voxel Traversal Algorithm for Ray Tracing", Eurographics, 1987.
- M. Roberts, "The Unreasonable Effectiveness of Quasirandom Sequences", 2018.
