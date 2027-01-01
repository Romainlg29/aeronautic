# How the infrared signature is captured

`crates/infrared-capture` works out how brightly an aircraft shines in the infrared from its
3D model. `crates/infrared-signature` is the file it writes and the lookup, and
`packages/signatures/src/infrared` the same lookup on a page. It is there so that an app can tell
whether a seeker sees the aircraft or its flares: the seeker itself is the app's.

## Areas, and not brightness

A radar cross-section follows from the shape alone. How brightly an aircraft shines changes
with its throttle, its speed and its altitude, and a file for each would be large and never
have the right one. So the file holds what the shape decides, **how large** each part is from
each side, and the lookup multiplies it by how brightly a blackbody shines that is as hot as
that part is now:

| Part         | Area                                                    | Temperature                                      |
| ------------ | ------------------------------------------------------- | ------------------------------------------------ |
| Skin         | What is seen of it, times its emissivity                | The boundary layer's: T (1 + 0.89 × 0.2 M²)      |
| Engine       | What is seen of the nozzles' openings, from behind only | The dry engine's exhaust                         |
| Dry plume    | See below                                               | The exhaust as it leaves, by the throttle        |
| Reheat plume | See below                                               | The same, and mixed in by how much burner is lit |

The skin and the engine count over what is behind the aircraft, `backgroundKelvin`, and never
less than nothing. The plume is times the air's pressure over sea level's, as a nozzle passes
less gas in thinner air and the gas is thin enough to see through.

A nozzle's opening is a disc of emissivity 0.95. A pipe is a cavity: what its walls do not
take up they send on to other walls, so its opening is nearly black, however it is modelled
inside. How wide it is is felt for with rays from the exhaust's node.

## The plume

Hot carbon dioxide and water shine in a few lines only. Two count: 2.5 to 2.9 µm, and 4.17 to
4.55 µm. In sea level's air a metre of exhaust absorbs them by 0.015 and 0.3. Both are fitted to the emissivities that
Bhatt and Mahulikar give for a plume's core at 6 km: 0.0015 to 0.004 in 1.9 to 2.9 µm and
0.016 to 0.038 in 3 to 5 µm. From 8 to 12 µm it shines nothing, where they have 0.0001 to 0.002.

The gas is hot in a core, as long as Lau's correlation says and longer for the air it flies
through, and mixes out behind it, as `@aeronautic/afterburner` draws it. It is marched through
for each sight line, with what is nearer dimming what is farther, up to the aircraft where
that is in front. The area is that of a blackbody as hot as the exit that would shine as much.

An engine passes as much air with its burner lit, so its nozzle opens: the capture widens the
plume by itself, by 1.32 for the default engine. Pose the model with its nozzles as on dry
thrust.

## The capture

Views from far off, drawn into a picture of depths on the CPU: 4 to an entry, at 4 cm to a
cell, on every core. The docs' fighter, of 221,000 triangles, takes 20 s on 4 cores without a
GPU. There are no waves whose phases matter, so 33 entries a side do where the radar needs 65.

A state whose sides differ is measured on both, told as
[the radar's is](radar-cross-section.md#whether-one-side-stands-for-both). Its nozzles have to be
across from each other as well, as `--engine` can name one of two.

## The file

The radar cross-section's square of directions, and its header. Each band has a table of a
blackbody's radiance every 8 K up to 4,096 K, so that no lookup works out Planck's law and
server and page agree on it. Between two entries it is within 1.3 % at 300 K in 3 to 5 µm, and
closer where it is hotter.

An entry is four bytes, side by side for one lookup to read at once: a quarter of a decibel a
step from 0.001 m², and 0 for nothing at all. One state in three bands takes 19 kB.

A lookup is addition, multiplication, division and comparison, as is `infraredHeat`. On
300,000 random directions, flights and throttles of the fighter, 1.2 million numbers, none
differed between Rust and a page. In Node a look takes 130 ns and `infraredHeat` 12 ns, and
neither allocates; in Rust a look takes 34 ns.

## Checked against theory

`crates/infrared-capture/tests/known_shapes.rs` and the unit tests:

| What                                                     | Off by        |
| -------------------------------------------------------- | ------------- |
| A blackbody over all wavelengths: Stefan and Boltzmann's | 0.1 % or less |
| Its share from 3 to 5 µm at 1000 K, 0.3605               | 0.001 or less |
| A sphere from any side: ε π r²                           | 0.5 % or less |
| A nozzle off its axis: the cosine                        | 3 % or less   |
| Across a plume's core: Beer and Lambert's                | 10 % or less  |
| A thin plume from 45°, 90° and 135°: alike               | 5 % or less   |
| The skin at Mach 1.8 and 6 km: 395 K                     | 5 K or less   |

The docs' fighter at Mach 0.9 and 5 km, from 3 to 5 µm, in W/sr:

| Off the nose | Full dry thrust | Full reheat |
| ------------ | --------------- | ----------- |
| 0°           | 9               | 43          |
| 45°          | 144             | 1,900       |
| 90°          | 199             | 2,700       |
| 135°         | 911             | 3,200       |
| 180°         | 1,063           | 1,500       |

From the side its plume is 16 times as bright on reheat. Bhatt and Mahulikar's ratios give
17 to 21. An MJU-7 flare a second after it lit, thrown at 250 m/s, shines about 5,900 W/sr
there by `@aeronautic/countermeasures`' estimates.

## How far to trust it

- It has not been compared with a measured aircraft. Take it as right in how it changes, and
  within a factor of two or three in how much.
- It is at the aircraft. The air between takes its part, most of all of a plume's lines, and
  the app has to say how much.
- The default engine is a low-bypass turbofan, 750 K dry and 1500 K at full reheat. The
  brightness goes with a high power of these: pass your engine's.
- The burner's soot and its flame inside the pipe are left out, so a smoky reheat is brighter.
- The skin is as hot all over, without the nozzles' outsides, hot bays, sunlight or the
  ground's glow on it. The plume leaves straight aft, whatever the nozzle's vectoring.
- Temperatures are what a steady minute gives. An app that wants an engine to cool slowly
  can follow `infraredHeat` with a lag of its own.

## Sources

- A. Bhatt and S. P. Mahulikar, "Infrared signature of aero-engine exhaust plume's potential
  core and aircraft surface from direct bottom view", The Aeronautical Journal 129, 2025: the plume's
  emissivities, its temperatures and the skin's.
- R. D. Hudson, _Infrared System Engineering_, Wiley, 1969: a tailpipe as a blackbody.
- J. C. Lau, "Effects of exit Mach number and temperature on mean-flow and turbulence
  characteristics in round jets", Journal of Fluid Mechanics, 1981: the core's length.
