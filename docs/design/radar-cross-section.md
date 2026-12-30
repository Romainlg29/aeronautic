# How the radar cross-section is captured

`crates/radar-capture` measures how large an aircraft looks to a radar from its 3D
model, on the GPU. `crates/radar-cross-section` is the file it writes and the lookup.

## Why not one number

A radar cross-section is the area of a sphere that would send as much back. A fighter's
changes by a factor of a thousand between its nose and its side. At 10 GHz the wave is
3 cm long and the aircraft 17 m, so its echo is the sum of thousands of parts whose
phases turn over as it moves by a twentieth of a degree. A file of every lobe would need
some 10⁷ directions a frequency, and no simulated radar could tell it from its average.

So an entry of the file stands for about a degree of directions and the whole of a band.
It has the **mean** cross-section over them, and the **fluctuation**: the variance over
the square of the mean. Together they are a gamma distribution, of which Swerling's
cases are members, and from which `Look::flicker` draws one pulse.

## What is added up

An amplitude is a complex number whose square is in square metres. Four passes add to
it, for each direction and frequency:

1. **Facets** (`facets.wgsl`): physical optics, the current that the wave makes on a
   conductor it strikes. For a radar that hears its own echo it comes to
   `(ik/√π) ∫ e^(−2ik m·x) dS cos θ`, with `m` toward the radar. Over a triangle the
   integral has a closed form, a divided difference of e^(iφ) at the corners, so a
   facet may be many wavelengths long. It is only cut (4 wavelengths) for one ray to
   say whether a piece is seen.
2. **Edges** (`edges.wgsl`): what physical optics lacks at a sharp edge, Ufimtsev's
   fringe wave. For a wedge of outer angle nπ and a wave at φ from its face, with
   `X = sin(π/n) / n / (cos(π/n) − 1)` and
   `Y = sin(π/n) / n / (cos(π/n) − cos(2φ/n))`, an edge of length L adds
   `(L/√π)(X − Y − P)` to a field along it and `(L/√π)(−X − Y − P)` to one square to
   it. `P` is what the facets have already counted, ½ tan φ for each face that is lit.
   An edge that is past the horizon is still reached, by a wave that clings to the skin:
   see below.
3. **Creeping waves** (`creeping.wgsl`): what goes round behind a smooth body and comes
   out on the other side. See below.
4. **Bounces** (`bounces.wgsl`): rays, 0.4 wavelengths apart, thrown from surface to
   surface up to 16 times (shooting and bouncing rays). From the second bounce on, the
   current that a tube of the wave makes sends some of it back to the radar, when
   nothing is in between. It is what makes intakes, bays and pylons large.

Many directions are read from one tracing of rays: 64, each with a frequency of its own,
within half a degree or so. Only what is seen and where the rays go is taken from the
view's middle, and the phases are each direction's own.

Path tracing, as for light, would not do: a radar's wave is coherent, and what makes a
shape stealthy is that echoes cancel. So rays carry a phase and a field, not a brightness.

## Waves that follow the skin

A field that is square to a conductor clings to it past the horizon, and one along it does
not. With `ξ = (kρ/2)^(1/3) · turn`, for a skin of radius ρ that has turned away from the
radar by so many radians, Fock's function leaves `0.915 e^(−0.8823ξ) (1 − 0.235 e^(−2ξ))` of
the field that lies on a lit skin.

- **To an edge.** A wing's rear edge, seen from ahead, is a degree or two past the horizon.
  Rays go out from ever higher above the edge until one is free. How high that is and where
  the last one struck give ρ and the turn, as of an arc. The edge's own fringe wave is then
  scaled by the function twice, there and back. After a depth of ξ ≈ 2 it is given up.
- **Round a body.** Where the horizon crosses a triangle a walk starts: it follows the skin,
  a step at a time, until it faces the radar again. A strip of width w comes back as
  `2w √(m₁m₂) · 0.965 e^(−0.8823ξ + 0.5094iξ − iπ/6) √|J|`, with `m = (kρ/2)^(1/3)/k` at both
  ends and J what became of the strip's width, a quarter of a wave later once its rays have
  crossed. The signs and phases are those of the exact series of a cylinder and a sphere.

A model is flat between its corners, so ρ comes from smooth normals, averaged over the
triangles around a corner that meet at less than 30°. A rim with kρ below 3 counts as if it
had 3, which fits the measured almond best.

Both cost some 10% of the time of the docs' fighter each.

## What a skin is made of

`--absorb` takes the same share of every echo. A real coat works at the frequency that it is
made for, and a pane lets the radar see what is behind. So a material can be a stack of
layers (`layers.rs`), each a slab with a permittivity and a permeability or a film with a
resistance, on metal or on air. A product of a matrix a layer gives what goes back and what
goes through, for a field in the plane of the turn and one across it. They are worked out
once, on a table of angles and wave numbers, which the GPU blends (`skins.wgsl`).

- A facet sends back its share, by the angle at which it is struck.
- An edge does so by what its lit faces send back **head on**: that fitted the measured
  plates better than the angle at which each is struck.
- A ray at a pane goes back or through by chance, and counts as much more as its way was
  unlikely. So it stays one ray. Up to four panes on the way back to the radar are counted.

A pane has no thickness in the model: a triangle is all of it. Where both faces of the glass
were modelled, each should be half. What is behind a pane is not shifted by refraction.

A model without such materials runs programs that know nothing of them. On the docs' fighter
those that do take 40% longer.

## Noise that averages to nothing

Rays on a grid cut a surface's rim into steps, and one ray says whether a whole facet is
seen. The error is an amplitude of its own, and squared it would only ever add: a stealthy
aircraft would look larger the coarser the rays. So each view is measured twice, with the
grid turned and moved at random. The mean of `a·b*` over the two has no such error,
where the mean of `|a|²` has. On the dogfight's jet, with rays 2 cm apart, nose on:
−5.0 dBsm so, −1.0 dBsm by the square, and −4.5 dBsm with rays 1 cm apart.

## The file

A square of directions for the left half of the aircraft: the hemisphere's octahedron,
turned by 45° so that the plane of symmetry is the square's rim. To find a place on it
takes no trigonometry and no root. The rim's entries lie on the plane itself, so the two
halves meet without a seam, and a symmetric aircraft needs only one. When one state is not
symmetric the file has two for every state, and those of the others are the same twice.

An entry is two bytes: the mean in steps of 0.5 dB from −60 dBsm, and the fluctuation in
steps of 1/64. With 65 entries a side, a band and a state take 8.3 kB.

A lookup blends four entries, in square metres and not in decibels, as they are means of
power. The square metres of the 256 levels are a table that the compiler works out. What is
left is addition, multiplication, division and comparison, which IEEE 754 defines to the
last bit, so a server and a page as WebAssembly agree. Some 20 ns, measured on a busy
machine.

## Whether one side stands for both

Measuring one side takes half the time, and is wrong without a word for a missile under one
wing. So each state is looked at before it is measured (`crates/airframe/src/sides.rs`): rays
4 cm apart go in from nine views, each with its mirror image, and what the two meet is
compared. A pair differs when only one of them strikes, when the surfaces are over 2 cm apart, or
when one absorbs more. More than 40 such pairs in a view, 0.064 m², and both sides are measured.

A model is never quite even, so a ray may move by 2 cm to find its like. The docs' fighter,
wheels up, then has 3 pairs in its worst view, and 27 where its sensors' windows are told from
its absorbing paint. A missile 13 cm thick and 3 m long has some 240 from the side. With its
wheels down the fighter is not even: its main gear's two forks differ. It takes 0.5 s a state on
4 cores.

What the rays do not meet first is not compared, as deep in an intake, nor is what is thinner
or smaller than that, as a probe. `--both-sides` measures all of it.

## A capture that stops

A full capture takes hours, and a GPU can fail in any of them. So each state's numbers go to
a folder next to the output as soon as they are measured, before they are rounded to the
file's steps. Each is named by a hash of all that they follow from: the triangles and what
they absorb, the settings, and the program itself. Nothing else says whether a state is still
good, so no list can go stale, and a state changed in `states.json` is measured again while
the others are kept. The random numbers start anew with each state, so a capture that was
stopped gives the same bytes as one that was not. What is lost is the state in progress.

## On a page

`packages/signatures/src/radar` reads the file in TypeScript. WebAssembly would need a build, a
loader and a call across for each lookup, for some twenty operations and a file read in
place. It rounds with `Math.fround` after each step: JavaScript's 64-bit addition,
subtraction, multiplication, division and square root, rounded once more, are those of 32
bits. So it gives the bits that Rust does: on 300,000 random directions of the dogfight's
jet and of a file of random bytes, 8.4 million numbers, none differed. Some 65 ns a lookup
in Node, on the same kind of machine. One case is in both sets of tests.

## Checked against theory

`crates/radar-capture/tests/known_shapes.rs`, at a wavelength of 3 cm:

| Shape                                      | Off by          |
| ------------------------------------------ | --------------- |
| Plate, square on: 4πA²/λ²                  | 0.00 dB         |
| Plate, its first side lobes                | 0.02 to 0.13 dB |
| Sphere: πr²                                | 0.03 dB         |
| Two walls at 45°, 35° and 25°, both fields | 0.20 dB or less |
| Three walls along their diagonal           | 0.20 dB         |
| Edge of a plate, edge on: L²/π             | 0.00 dB         |
| Small spheres, 5 to 10 waves round: Mie    | 0.6 dB or less  |
| Lens along its chord, far edge: Fock       | 1.0 dB or less  |
| Corner behind half a wave of glass         | 0.6 dB or less  |
| Salisbury screen, at its own wave          | below −40 dB    |

## Checked against measurements

The Austin RCS Benchmark Suite of the University of Texas has small models measured in a
chamber, from all round, with the field level (H) or upright (V). Each figure is the mean, over
18 means of 10°, of how many decibels the capture is off. "Before" is without the waves that
follow the skin.

| Model, and its length in waves | GHz   | H, before | H, now | V, before | V, now |
| ------------------------------ | ----- | --------- | ------ | --------- | ------ |
| NASA almond, 4                 | 5.12  | 7.2       | 7.1    | 4.4       | 4.7    |
| NASA almond, 9                 | 10.25 | 4.5       | 4.5    | 3.3       | 2.5    |
| Metal plate, 6                 | 7     | 2.1       | 1.6    | 0.7       | 0.6    |
| Metal plate, 9                 | 10.24 | 2.1       | 1.8    | 0.3       | 0.3    |
| Aircraft, intake closed, 5     | 7     | 2.4       | 2.3    | 3.5       | 3.9    |
| Aircraft, intake closed, 8     | 10.25 | 3.3       | 3.3    | 4.7       | 4.5    |
| Aircraft, intake open, 8       | 10.24 | 3.5       | 3.5    | 4.8       | 4.0    |

So the waves that follow the skin help a little at X band, and at 5 waves or fewer they can
do harm. What is left is mostly too small, and comes from what the method lacks: the almond's
tip, along whose thin rim a wave is guided (some 20 dB), and waves that go from edge to edge.
Such models are a hard case. A real fighter is 500 waves long at X band, where these count for
less, but no measurement of one was found to show it.

Two of the plates are not metal, and there the layers count for more than anything else.
"As metal" is what the tool said before it knew them:

| Plate                                       | GHz   | H, as metal | H, now | V, as metal | V, now |
| ------------------------------------------- | ----- | ----------- | ------ | ----------- | ------ |
| Clear, 1.5 mm, permittivity 2.6             | 5.12  | 19.4        | 2.9    | 18.9        | 2.0    |
| The same                                    | 7     | 16.7        | 1.8    | 15.2        | 1.7    |
| The same                                    | 10.24 | 14.3        | 1.3    | 12.7        | 1.9    |
| Metal, one side under 1.5 mm of an absorber | 5.12  | 6.1         | 3.5    | 3.0         | 0.6    |
| The same                                    | 7     | 7.0         | 3.9    | 3.7         | 1.0    |
| The same                                    | 10.24 | 5.0         | 3.3    | 2.7         | 1.2    |

The coated plate is too strong with the field level, by 5 to 9 dB at 30° to 80° from the coat:
an edge under a coat sends back less than what its faces do. So a coated wing seen at a slant
may be stealthier than the file says.

`crates/radar-capture/examples/measured.rs` makes the comparison. The files are not in the
repository: they are at <https://github.com/UTAustinCEMGroup/AustinCEMBenchmarks>, parts II.B,
II.C, II.E, III.A, IV.A and IV.C, © University of Texas at Austin.

How fine the cuts have to be was found on the dogfight's jet, at seven entries in the X
band. On its version of 29,000 triangles, rays and facets of half the size moved none by more
than 0.4 dB. Nose on, where the intakes count, 6 bounces are too few: there 12 gave
8 dB more. On its version of 400,000 triangles, going from 16 bounces to 40 moved the entries
by 1 dB or less.

A software Vulkan and the GPU of a Mac agree. The same jet, clean, with 10 dB on
`Airframe_RAM*` only, X band, 33 entries a side: 0.077 m² on the first and 0.079 m² on the
second, as the mean in square metres over a cone of 30° about the nose.

What absorbs matters more than any setting above. With 10 dB on the intakes' walls
(`Intake_Interior`) as well, that 0.077 m² is 0.031 m², as the rays that enter an intake
strike its walls many times. Say which materials absorb whenever you compare two figures,
and over which directions they are averaged.

## The docs' fighter

`apps/docs/public/fighter.rcs`, for the live example, is from

```sh
cargo run --release --bin radar-capture -- apps/docs/public/fighter.glb \
  --output apps/docs/public/fighter.rcs --band X --play ANIM_Gear_Retract=1 \
  --absorb 'Airframe_RAM*=10' --skins skins.json --states states.json --side 33 --views 1
```

with `[{ "name": "clean" }, { "name": "bay open", "play": { "ANIM_Bay_Open": 1 } }]` in
`states.json`, and in `skins.json` a canopy with a film of gold and sensors behind sapphire:

```json
[
  {
    "material": "Canopy_Glass_Gold",
    "behind": "air",
    "layers": [
      { "ohmsPerSquare": 15 },
      { "millimeters": 12, "constants": [{ "permittivity": [2.7, 0.02] }] }
    ]
  },
  {
    "material": "Sensor_Window",
    "behind": "air",
    "layers": [
      { "millimeters": 6, "constants": [{ "permittivity": [9.4, 0.001] }] }
    ]
  }
]
```

That is half the default resolution, for a machine with no GPU: 45 minutes on 4 cores. Both
layers are guesses, as is the 10 dB of the paint. From the nose and 10° below it sends back
18 m², against 0.1 m² as the median within 30° of the nose. That glint is two bounces in the
intakes, between `Intake_Interior` and `Metal_Dark`: with either of them absorbing it is gone.
It is a degree wide, so half as fine a square misses it. The sensors' windows are 7 cm across
and count for nothing there. The canopy sends back 0.8 dB less from 60° above the nose than one
of metal, as its film is nearly as good. `fighter.infrared` beside it takes the same model, clip and
states.

## How far to trust it

- It is a high-frequency method. Parts smaller than two or three wavelengths, and bands
  below about 1 GHz, are beyond it.
- It leaves out what goes from edge to edge, what is guided along a thin rim, and gaps and
  rivets that the model does not have. For a stealthy shape these can be the most of what is
  left, so take what is below −20 dBsm or so as "very small", not as a number.
- Everything is metal unless `--absorb`, `--glass` or `--skins` says otherwise. The layers of
  a real coat are seldom published, so a capture is as good as the guess.
- Cavities behind glass are only as real as what the model has in them.
- The model is the aircraft: its panels are as flat, and its intakes as deep, as they were
  drawn. No measurement of a full-size aircraft was found to compare it with.

## Sources

- P. Ya. Ufimtsev, _Fundamentals of the Physical Theory of Diffraction_, Wiley: the
  wedge's coefficients.
- E. F. Knott, J. F. Shaeffer and M. T. Tuley, _Radar Cross Section_: physical optics,
  the shapes with a closed form, and Swerling's cases.
- V. A. Fock, _Electromagnetic Diffraction and Propagation Problems_, Pergamon: the wave
  past the horizon.
- J. J. Bowman, T. B. A. Senior and P. L. E. Uslenghi, _Electromagnetic and Acoustic
  Scattering by Simple Shapes_: the exact series of cylinders and spheres.
- H. Ling, R.-C. Chou and S.-W. Lee, "Shooting and bouncing rays: calculating the RCS of an
  arbitrarily shaped cavity", IEEE Transactions on Antennas and Propagation, 1989.
