# How `@aeronautic/gunfire` works

The reasons behind the code, moved out of its comments.

## Where the numbers come from: nowhere measured

This package departs from the rule the others keep, that every number has a
source. Its defaults are visual estimates: chosen by eye to look right on the
docs' fighter, and not a real gun's, round's or propellant's. They keep physical
units, so the exposure, the haze and the glare treat them as they treat the
other effects' lights, but the units do not make them data. Each is a setting,
and the docs say the same. The rate, 2500 a minute, is the hint the docs'
fighter carries on its muzzle.

What is worked out rather than chosen: where things go once they have left the
muzzle, the air's haze, the eye's glare (CIE 146), and how the air's turbulence
spreads the smoke.

## Everything is a Gaussian swept along a line

A tracer over an open shutter, a flash's tongue and a length of smoke are the
same thing to draw: a soft ball moved from one point to another. Its picture is a
Gaussian across the line, and along it the difference of two error functions
over the line's length as the eye sees it. That form has what drawing it needs:

- **Lengths join without a seam.** Two laid end to end add up to exactly the one
  line they make, so a smoke trail is a row of separate lengths with no beads
  where they meet, and none needs to know its neighbour.
- **Seen end on it is right.** The line's length on the screen goes to nothing and
  the two error functions to a Gaussian: a round ball, holding all its light.
- **It keeps its light.** Drawn at least two pixels wide, a far tracer is wider
  and dimmer, not brighter.

Each is one instance of a quad, laid in the camera's view space on the CPU in
doubles. The mesh takes the camera's own transform, so three's view space
position, and so its depth, are right without a vertex node of our own.

The smoke and the light are one place among the other effects: both are sorted
from the middle of the smoke and the muzzles, the smoke made first so that it is
drawn first ([core.md](core.md), "Which effect is in front"). The glare is over
them, on the eye.

## Tracers

A round slows in proportion to its speed squared, which gives v₀ / (1 + t / t½),
and a distance v₀ t½ ln(1 + t / t½), t½ being the time to halve its speed. Its
fall is ½ g t², the drag on the fall left out. In closed form, a late or a
long frame moves none of them, and the streak's far end is the same formula a
shutter's time earlier.

A tracer is a point: a σ of 12 mm, two pixels at the least, and a 250th of a
second's streak. The first defaults, 4 cm, 3000 cd and a sixtieth, drew a long
glowing tube up close, most of all in slow motion, where 16 m of streak hung in
the air. So the shutter keeps real time whatever `timeScale` is, and a pause
keeps the last streak.

The streak is the path past the aircraft, not through the air: a camera that
flies with the aircraft sees the first. One watching from the ground would see
the second, which at a fighter's speed differs by a fifth.

## The flash

A flash is far shorter than a frame. Each frame works out how much of itself was
lit, and draws the flash at that share of its brightness, as film would: so
the flicker is the rate beating against the frames, and slowing `timeScale`
shows each flash whole. Its reach changes from round to round by the golden
ratio's steps, which never repeat and never bunch.

Three's point light at the muzzle follows it. The pool is fixed, since adding a
light recompiles every material in the scene.

## The smoke

A length is laid every twentieth of a second of fire, from where the muzzle was
to where it is, and stays in the air as the aircraft flies on. What a setting
gives is an area of light stopped a second, so a faster aircraft draws the
same smoke thinner. Its σ² grows by ½ ε t³, the spread of the inertial range,
as the flares' smoke does.

It is lit by the sun and the sky, once, and not by the flash. It leaves the
muzzle at rest in the air, and goes straight back: nothing carries it round the
airframe, so from a gun ahead of the wing root it runs into the body, hidden, and
comes out behind.

There is no wind setting. Everything here is laid from the aircraft, and the
airspeed says how fast the air goes past it, wind and all: smoke at rest in a
moving air mass is already where it should be.

## What a round hits

The app finds the hits. A ray cast needs the app's own scene, its terrain and its
physics, and the package would guess wrong about all three. `stopRound` gives
it each round's stretch of the frame, and a hit is a plain object, so one from a
server or a replay draws the same.

Its stretch is worked out in the air as it is at the end of the frame, not kept
from the frame before: a world that moves its origin then makes no kilometre-long
ray.

Every round is flown while `stopRound` is given, the tracers in one pool and the
unseen ones in another. Flying only the tracers was tried first: it was a fifth
of the ray casts, but a gun with no tracers then hit nothing, and a burst left
a fifth of its dust. Without `stopRound` nobody asks, and the unseen are not
flown. Their number is not the quality's: what is hit must not depend on it.

Five times the hits fill the pool of jets in a long burst. The oldest 40 % thin
out as the room goes, so that none vanishes.

`position`, `normal` and `direction` are in the group's frame or in `object`'s, so
the position found on an aircraft goes to `@aeronautic/damage`'s `addPoint` as it
is. The two packages share no type and do not depend on each other.

**Everything thrown out is one of the lines above.** A spark is a tracer's streak.
A jet of dust or water is a length of smoke whose near end leaves slower than its
far end, so it stretches as it goes. Round puffs, tried by other packages, read
as balls when there are this few of them.

**One motion for all.** Its speed through the air dies off as exp(-t / T), which
has an exact path with the wind and the weight in it: a fleck's place is worked
out from its age, and nothing is stepped. Dust is stopped in 0.22 s and hardly
falls, so its launch speed is its height over 0.22 s. Water is stopped in 4 s,
which leaves gravity to bring it down, and leaves at √(2 g h). A drag that grows
with the square of the speed, as the tracers', has no such path once the weight
counts.

**Torn by noise**, in the line's own frame and scaled by its width, so the pattern
grows with the jet. The noise thins it and darkens its folds: without the second,
twenty hits in one place made a flat patch of one colour.

**Dust is kept its own width over the surface** it came from. Its quad is upright,
and the ground would cut it in a straight line.

Within the one mesh the jets are not sorted. Those of one hit have one colour, so
their order hardly shows; dust in front of spray can be drawn behind it.

The dust starts lit by day where the gun's smoke starts dark: a gun is at home at
dusk, but black dust is only ever a mistake.
