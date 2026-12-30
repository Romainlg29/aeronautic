# How `collision-capture` works

`crates/collision-capture` works out from an aircraft's model what of it touches the ground and what it runs into, once, and
writes that to a file of 8 kB. `crates/collision-shape` reads it in Rust, and `readCollisionShape` of
`@aeronautic/flight-model` on a page.

## Two shapes, for two questions

**The ground is flat under an aircraft**, or nearly: the flight model takes it as a plane. A plane can only touch the convex
hull of the whole aircraft, whatever is between its parts. So the ground needs no hulls and no triangles, only that one hull's
corners: 53 points on the docs' fighter, of its 188 000 triangles. Each has the name of the part it is on, so an app knows that
it was the left wing's tip.

**Anything else** (a building, another aircraft, a bullet) can get between the wing and the tail. For that there are convex
hulls that follow the parts, as every physics engine takes them. The flight model does not use them.

## Points and hulls of 2 cm

A hull is quickhull's, the furthest point first. It stops once no point is more than about 2 cm outside of it, or it has 48
corners (64 for the ground's). So a hull is inside of the true one by at most that, and round parts do not cost hundreds of
corners.

## Cutting an aircraft into hulls

The aircraft is cut by planes across its axes. The plane taken next is the one that saves the hulls the most volume, out of 47
along each axis of each piece. It is cut into twice as many pieces as wanted, and those that cost the least to join are then
joined, as the first cuts are made without knowing the later ones.

To try 47 planes, the piece is cut into 48 slabs once and each slab is brought down to its hull's corners. What is before a
plane is then the hull of the last one and one more slab, so all of an axis costs about two hulls of the piece, not 94.

- **A model is only a skin.** Volume alone had it cut a body into its four walls, with nothing between them. So the
  inside is filled with places on a grid, 160 along the aircraft and four times finer in height: those that the skin
  hides from ahead, behind, above, below and both sides. A model need not be closed for that. An open duct is outside.
- **Both sides are cut at once**, if `is_even` finds them alike: the right half is cut, a cut across the span takes a piece off
  each side, and the left is the right's mirror image. A physics engine then has no reason to roll the aircraft.

The docs' fighter, by how far the skin is under the outside of the hulls, over half and over nine tenths of their area:

| `--hulls` | half  | nine tenths | file    |
| --------- | ----- | ----------- | ------- |
| 6         | 30 mm | 261 mm      | 5.0 kB  |
| 10        | 9 mm  | 317 mm      | 6.1 kB  |
| 16        | 6 mm  | 67 mm       | 8.3 kB  |
| 24        | 5 mm  | 463 mm      | 10.4 kB |

The nine tenths jump about: they fall on the openings of the intakes and nozzles, which hulls close, and where those are cut
changes. 16 is the default. The command prints both numbers for any model.

It takes 2 s on 4 cores in a cloud machine, 0.6 s of it to see whether the sides are alike.

## Wheels

They are looked for with the gear down: in the state `gear`, which is made of the other end of a clip with "gear" in its name, or
in the model as it is. Nodes named after a tire, or else after a wheel, are cut into the pieces of skin that hang together, and a
piece as high as it is long is a wheel. So one mesh can hold all three legs. Wheels closer than 1.4 of their diameters are a bogie, and
are given as one, as the flight model takes at most 8.

The tail strikes where the first point behind the main wheels meets the ground that they roll on, and a wing in the same way
to the side of one of them. The legs are as the model stands: no more or less pressed. A tail-dragger has no such angle.

## What a state adds

A store has the points that it adds to the hull of the clean aircraft, and up to 8 hulls. The gear has hulls and
no points: its wheels touch, and its doors and struts, inside of them, would only scrape once a leg is gone.

What is left out: a rotor's blades (use `--without`), controls that move, a gear leg that breaks, and anything bending.

## The file

Little endian, one thing after another. A list starts with its length and a name with its bytes', both in 16 bits.

| what                                                                     | size              |
| ------------------------------------------------------------------------ | ----------------- |
| `ACOL`, then the version, 1                                              | 2 words           |
| how far the nose comes up and a wing goes down until they strike, or 0   | 2 floats          |
| the names of the parts                                                   | a list            |
| the wheels: the axle's middle, the radius, the width; how many tires     | 5 floats, 16 bits |
| the states, the clean aircraft first: its name, its points and its hulls | a list            |
| a point: its place, and its part among the names                         | 3 floats, 16 bits |
| a hull: its least corner and its size                                    | 6 floats          |
| its corners, in 65535ths of that size                                    | 3 × 16 bits each  |
| its triangles, by their corners                                          | 3 bytes each      |

Places are in the aircraft's own axes, x right, y up and z aft, metres from the model's origin. A page reads it in 0.09 ms.
A change of layout raises the version, and both readers refuse any other.
