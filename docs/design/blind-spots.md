# How the blind spots are captured

`crates/blind-spot-capture` works out from a 3D model what an aircraft's own airframe hides from
its pilot, its radar or its missile warning. `crates/blind-spots` is the file it writes and the
lookup, and `packages/signatures/src/blindSpots` the same lookup on a page. An app asks it before
it lets a pilot call out a bandit, a radar find one, or a warning go off.

## Rays

From each aperture, 16 rays to an entry go out to infinity, through the tree of boxes that the
other tools use, on every core. The first triangle that is not glass or a radome stops one: which
does not matter, so the walk ends there (`Bvh::is_blocked`). One tree serves every sensor of a
state, with a list of which triangles count for each.

A sensor sees along a ray when any of its apertures does. So a pilot is two eyes, which between
them see past a post thinner than they are apart, and a missile warning is all of its detectors.
The field of view is a cone, tested per ray and put into the entries. An app with a gimbal's
limits of its own leaves it out and tests them itself.

The docs' fighter, 221,000 triangles with 5 sensors of 13 apertures in 3 states, takes 0.7 s on 4
cores without a GPU, of which most is reading the model.

## The file

The radar cross-section's square of directions, always both halves, as few sensors are on the
middle line. An entry is how much of it is clear in 16 steps, two to a byte. A single bit would
leave steps of a whole entry along each edge; with 4, blending the four about a direction puts the
edge back between them.

At 65 entries a side, 1.4° apart, a sensor takes 4.2 kB a state. The three states and five
sensors above are 64 kB, which gzip makes 3 kB, as most of it is all clear or all hidden.

Compared with rays along 100,000 directions on the fighter, by entries a side:

| Sensor               | 65     | 129    | 257    |
| -------------------- | ------ | ------ | ------ |
| Pilot                | 0.12 % | 0.05 % | 0.03 % |
| Six infrared cameras | 0.34 % | 0.17 % | 0.06 % |
| Missile warning      | 0.17 % | 0.09 % | 0.03 % |
| Radar                | 0.08 % | 0.04 % | 0.02 % |

These are the directions where `sees` is wrong, all along an edge. A head that moves by a
centimetre moves the canopy's frame by a degree, so 65 is the default.

A lookup is addition, multiplication, division and comparison. On 300,000 random directions over
all sensors and states, none differed between Rust and a page. It takes 18 ns in Rust and 84 ns in
Node, and makes no object.

## Checked against known shapes

`crates/blind-spot-capture/tests/known_shapes.rs`:

| What                                                         | Off by            |
| ------------------------------------------------------------ | ----------------- |
| A disc that covers a cone of 5°, 30° or 70°: its share       | 0.002 or less     |
| The same, where its edge is all round, at 129 entries a side | 0.5° or less      |
| A field of view of 80° with nothing ahead: its share         | 0.001 or less     |
| A 4 cm post half a metre ahead, for two eyes 6.3 cm apart    | Nothing is hidden |

## How far to trust it

- It is as good as the model: a seat, a frame or a mirror that is not modelled hides nothing.
- The head is still. A pilot leans and twists round the seat and the frames. List more places
  in `from` for how far yours moves.
- What it looks at is far away. Near by, an aperture is not at the aircraft's origin: pass the
  way from the sensor's `placeMeters`. For a sensor of several apertures that is their middle, so
  the answer is rough for something nearer than a few aircraft's lengths.
- Glass is clear and a radome is not there. Neither bends or dims what passes.
- A radar is a ray, without the waves that bend round an edge.
- Rotors and propellers are as the model has them, still. Leave them out with `--without`.
- Only the airframe hides: the ground, the clouds and other aircraft are the app's.
