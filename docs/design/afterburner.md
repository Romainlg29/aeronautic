# How `@aeronautic/afterburner` works

The reasons and the physics behind the code, moved out of its comments. Each section is named where the code points to it.

## The air the engines run in, from the International Standard Atmosphere

Worked out once per profile on the main thread and handed to the shader as
uniforms, so there is one copy of it and the GPU never walks the layers. The
atmosphere itself is the core's, so the engines and the wing vapour fly
through the same day

## Draw order

Put the instances in draw order, furthest plume first.

The plumes blend over one another in instance order with no depth test, so
a near plume drawn first is painted over by the far one behind it. A clean
jet's glow barely shows it; a sooty cluster seen obliquely does. Each plume
is measured by the nearest point of its axis, and the slots are only
rewritten when two are out of order by more than a little, so plumes side
by side do not swap back and forth every frame.

## Every plume in one batch, drawn as one instanced mesh in the scene

The mesh carries itself: it reads its nozzles' world matrices and advances
its clock from its own onBeforeRender, which three calls just before it
uploads the instance buffers. So nothing has to be called every frame, and
nothing written there is a frame late

## One nozzle's instance, as the material reads it

Static: everything a moving throttle cannot change, one interleaved buffer
written when a nozzle is added or retuned, and never otherwise

## What colour, and how bright, a thing at one temperature glows

Planck's law integrated against the CIE 1931 observer and taken into linear
sRGB, which is the whole reason a plume reads as _fire_: the colour of soot
at 1500 K and the colour of it at 2500 K are not two picks off a palette,
they are one curve, and its brightness climbs about a hundredfold between
the two. Nothing else in the shader decides what colour the flame is

Normalised so a blackbody at REFERENCE_TEMPERATURE_KELVIN has a luminance of one,
which is the unit every emission in the plume is measured in

## How far the gas swings either side of the jet's temperature through a cell

Through the expansion fan behind a disk it speeds up past the jet's Mach
number and cools well below the jet; through the disk it is brought nearly
to rest and recovers most of its stagnation temperature. The stagnation
temperature bounds the hot end, and a perfectly matched jet swings not at
all, so the swing is the mismatch's share of the way up to it

## The nozzle opening with the ram

A jet's nozzle opens up as the ram raises the pressure in its pipe, so the
gas leaves faster, cooler and nearer the pressure the nozzle was designed
for, until it is as wide as it goes. Standing, or a rocket's fixed bell,
it is as built

## The plumes, drawn as proxy hulls in one instanced draw call

Every plume is one instance of a hull, so a pixel only runs the maths for the
plumes whose hull covers it, and everything camera-dependent comes from the
camera three is actually drawing with. Inside the hull the fragment marches
the ray through the plume and solves the radiative transfer along it: what
the hot gas and its soot emit, less what the soot in front absorbs, and how
much of what is behind still gets through

That last part is why the blend is premultiplied rather than additive. A
sooty plume hides what is behind it, and a clean one lets it through; the
colour of both comes out of Planck's law at the local temperature

## Sharing the steps out by area

How much of the screen the plume covers, as a share of a screen height
squared. Up close a near plume fills the frame and every pixel of it marches,
so the steps are shared out by area: a frame costs about the same however
close the camera comes, and at that range the features a step resolves
are many pixels across anyway

Measured from the nearest point of the axis, not the nozzle: a camera in the
tail of a long plume is far from the nozzle and still inside the gas

## Marching the shock train

The shock train is the one thing in the field finer than the budget's
stride, and the budget follows how much screen the plume covers. Marched
at that stride, a cell is hit or missed by where the camera stands, and
the diamonds slide and fade as it moves. So the stretch of ray inside
the train is marched at a set number of samples per cell, tied to the
plume and not to the view

## The entry jitter

A per sample offset so the steps do not band. Seeded in whole cells of
the plume's own frame, so it holds still on the plume as the camera
moves, and split per pixel by interleaved gradient noise: neighbouring
pixels mostly enter in the same cell, and offset alike they march in
lockstep and the bands come back as ripples round the plume. The pixel's
share would make the root shimmer with the camera, had the root not
been marched finely in the train, where the step error it moves is small

## The potential core

The potential core: gas that has not met the air yet, at the exit's own
temperature. A cone, the full nozzle at the lip and closing to a point at
the end of the core, as the mixing layer eats in from the lip line while
it grows outward. That narrowing cone is the hot, bright flame a fighter
shows, and what makes it read as a flame rather than a barrel

## The barrel shock

The barrel shock: a thin sheet of gas heated passing through it, from the
disk's rim out to its widest mid-cell and back in to the next disk. Where
it runs parallel to the axis a ray down the axis grazes it for its whole
bow, so seen from astern each cell is a ring, and as the core narrows
downstream the rings nest. Side on, it outlines the diamond

## The expansion fan

Hot by the whole swing behind a disk, cold by most of it in the fan
The expansion reaches the whole supersonic jet, not only its core, and
being a share of the excess it fades out through the mixing layer itself
Not at the lip itself, though, where the gas is still what left the bell

## The plume's TSL, for building a material of your own or changing this one

Everything here is plain TSL over explicit inputs: the noise, the blackbody,
the jet and its temperature field, and the material that puts them together

## The noise the plume is made of, as TSL

The eddies and the meander read a small volume of gradient noise baked at
start up: one fetch an octave, and one for both curves of the meander (see
noiseVolume.ts). The hashed value noise stays for anyone's own hooks

Each of these compiles to one native function, so calling them in a loop
costs a call rather than another copy of the code

## The plume as a jet: a temperature field and what is in it

Nothing here is drawn to a shape. The vertex stage works out the fully
expanded jet from the nozzle and the gas, and the fragment stage asks, at each
point a ray crosses, how much of the gas there is exhaust and how hot it is,
using the self-similar structure every round jet has: a potential core that
is still pure exhaust, a mixing layer that eats into it and spreads, and past
the core a profile that relaxes to a Gaussian and decays as one over the
distance. Inside the supersonic core the gas expands and recompresses through
a train of shocks, and behind each Mach disk it is hotter

Then the material does radiative transfer through it: soot and particles
absorb and emit as blackbodies at the local temperature, the gas adds its own
band emission, and the colour of everything comes out of Planck's law

Every function here is plain TSL over explicit inputs, so a custom material
can call any of them. The point is always in the nozzle's own frame, metres
from the exit plane, with +X running aft down the plume

## The eddies' noise, baked once into a small tiling volume

Hashed value noise costs eight hashes and seven mixes an octave, and the
eddies are the dearest part of a sample. Baked into a 3D texture, an octave
is one filtered fetch. It is built here at start up, as the blackbody lookup
is, so the plume still ships no assets

Gradient noise rather than value noise, now that it costs nothing more: its
lattice does not show through once the domain is stretched along the flow.
It is graded to the mean and spread value noise had, so every dial that was
tuned against the one reads the same against the other

## The shape of a nozzle's exit, for nozzles that aren't round

The outline is a superellipse, |u / a|^n + |v / b|^n = 1: an ellipse at
n = 2, a rounded rectangle as n climbs, a diamond at n = 1. Its width a runs
along the nozzle frame's z and its height b along its y, before the roll

`nozzleRadiusMeters` stays the nozzle's size, as the radius of the round exit of
the same area: the same mass flow, so every length the jet works out from it
holds, and a preset's radius fits any outline

## Where the instances are measured from, and when that place stops working

Every plume is described as an offset from one anchor, in float32. A metre
from it resolves to a nanometre; six thousand kilometres from it resolves to
about half a metre, and a plume whose origin is quantised to half a metre
does not sit on its nozzle

The anchor is planted on the first frame. On the first frame the aircraft may
not have been placed in the world yet — a nozzle still carrying its local
model matrix reads as a few metres from the scene's origin, which is a
perfectly plausible position and an entire planet away from where the
aircraft actually is. Nothing about it looks wrong from the inside, so the
only way to catch it is to keep checking

## How far the anchor may sit from the nozzles it measures, in metres

A kilometre: comfortably more than any formation spreads over, and far less
than the distance at which float32 stops resolving a nozzle

## The proxy hull

The geometry is a unit prism, shared by every instance. The vertex stage opens
each ring to the field's extent at that end of its own plume, which makes it
a frustum fitted to each jet: the jet's half-width grows piecewise linearly
and only ever faster, so the straight line between its two ends bounds it

## What a jet is, worked out from the nozzle and the gas, as pure functions

The plume is not drawn to a length or a width anyone chose. It is the jet the
nozzle makes: the exhaust expands or recompresses to the ambient pressure,
which sets how wide it really is and how fast and hot it leaves; that sets how
long its potential core lasts, how far apart its shock cells stand and how
fast its mixing layer spreads; and those set everything you see

Every one of these is written twice, here and in TSL in `nodes/plume.ts`. The
main thread needs them to cull and to report, the GPU needs them to draw, and
the two disagreeing is a plume culled at a length it is not drawn at. So they
are tested here, and the shader is written to match line for line

## Soot and pressure

How steeply a jet's soot falls with the pressure it burns at. A hydrocarbon
flame's soot climbs as about the pressure to a power of one to two, and an
afterburner burns at the ambient times its inlet's ram: so high up the
yellow soot glow fades and the blue of the burning gas shows through it

## Where a jet carries soot

Where an air-breathing engine's exhaust is hot enough to carry soot, in
kelvin: none at the first, all of it by the second. A jet's soot is its
burner's flame's, made in the rich spray and glowing yellow because it is
in a flame. A dry turbine runs lean and burns its soot out long before the
nozzle, and a burner barely lit has not got hot enough to make any. Soot
drawn in gas that cool could not glow, and would only darken the sky behind
it: smoke a jet does not leave

## Presets, and turning partial input into the complete dials the batch draws

A preset is an engine _and_ a camera: the params ride on each nozzle, and the
profile on the batch the nozzle is drawn by. Each is written for one nozzle
size and scales to any other — the length, the shock spacing and the eddies
are not params at all, they come out of the jet's diameter

## What a rocket shares, against a jet

No burner to light, so the gas is as hot at any throttle and a throttled
engine is a lower chamber pressure: a more overexpanded bell and a tighter
shock train. And a plume seen by day, through a camera stopped well down

## Where the presets come from

Every value below is a real engine's, or as near as the open literature has
it: exit Mach from the bell's expansion ratio, exit pressure at sea level,
exit static temperature from the chamber temperature and the expansion, and
the exhaust's gamma and molar mass from its equilibrium composition. What is
tuned is the exposure, as it would be for a photograph of each

## RP-1 and liquid oxygen, a gas-generator first stage at sea level

Kerosene burns rich, and the gas generator's exhaust richer: the plume is
full of soot, which glows a luminous yellow where the leftover fuel burns
in the air and goes to dark smoke where it has cooled. Expansion ratio 16,
so Mach 3.3 at the exit, a little overexpanded at sea level

## Hydrogen and liquid oxygen, a staged-combustion main engine at sea level

Water is all it makes, and water barely glows: the plume is nearly clear,
and the air shimmers through it before you see any flame. A 69 to 1 bell
is badly overexpanded at sea level, so the first Mach disk is a hard,
white-hot standing shock just aft of the bell, the gas behind it heated
almost back to chamber temperature

## Methane and liquid oxygen, a full-flow staged-combustion engine at sea level

Burns nearly clean, so the plume is translucent: the blue-violet of the
radicals in the core, a bright and sharply cut train of diamonds, and a
thin orange where a trace of soot burns out in the air

## A solid rocket booster, ammonium perchlorate with aluminium

A fifth of the exhaust by mass is molten alumina, which is white and glows
at the gas's own temperature: the plume is an opaque white-yellow column
too dense to see into, and the smoke it leaves scatters the sky

## What a rocket burns, and how rich it burns it

A rocket runs fuel-rich on purpose: lighter exhaust is faster exhaust, and a
cooler chamber is a chamber that survives. What it does not burn leaves with
the exhaust, and that one choice sets most of what the plume looks like:

- the fuel left over burns again where it meets the air, the bright sheath
- a hydrocarbon run rich cracks into soot, which is what makes a flame yellow
  and its smoke dark; at an even mix there is oxygen enough to burn it clean
- and the chamber is hottest a little rich of an even mix, cooler either side

So these turn a fuel and a mixture ratio into the params that carry it. Each
law is shaped from the combustion literature and scaled so the shipped
engines come out where their presets are

## The dials split three ways, and the split is the whole shape of this module

`AfterburnerParams` is what one engine is: its nozzle, the gas leaving it and
what that gas is carrying. They ride on the instance, so two engines on one
airframe may burn differently. Every one of them is a physical quantity, in SI
units, and there is no colour among them but one: the plume's colour comes
out of its temperature, through Planck's law, and nowhere else

`AfterburnerProfile` is the world the engines run in and the camera looking
at them: the air, the exposure, the shutter. It rides on the material as
uniforms, shared by every nozzle in one batch and free to move while it runs

`AfterburnerQuality` is what a frame may spend. The step counts are uniforms
too, the march's bound being dynamic; only the octave count is compiled in

## The pressure ratio

Exit pressure over ambient, at full power, standing still at sea level

Above one the jet is underexpanded and balloons, then recompresses through
a train of shocks; below one it is overexpanded and pinches. At exactly one
it leaves clean and the diamonds all but vanish. This is the one number
that decides how strong the shock diamonds are

It moves with the air the profile puts the engine in. A rocket's exit
pressure is fixed by its chamber, so as the air thins with altitude the
ratio climbs and the plume balloons. A jet's is fixed by what its inlet
swallows, which falls with the air and climbs with the ram of flight

## The shutter

How long the shutter is open for, in seconds

This is the motion blur, and it is what lets the exhaust move at its real
speed at all: at 2000 m/s the gas crosses its own eddies many times a
frame, and a camera records that as streaks, not as eddies. So the noise is
stretched along the flow by exactly what the gas travels while the shutter
is open, and slow gas downstream resolves into eddies while fast gas at the
nozzle is the smooth streaked barrel a photograph shows

## The light a plume throws

`src/light`. The plume adds up its own light on the CPU: the steady part of the shader's gas (`gasAt.ts` is `nodes/gas`,
without the eddies), over 32 stations and 8 rings, each ring dimmed by the soot outside it on its near side and its far
one. That gives the intensity seen abeam, and from its first and second moments along the axis the even line that is
spread out as much. The line is never let start ahead of the nozzle, where it would light the airframe from inside.

Checked against the shader, by drawing each preset from the side into a float target and adding its pixels up. Red, green
and blue are in m² of a 2000 K blackbody:

| engine at full power | drawn              | added up           |
| -------------------- | ------------------ | ------------------ |
| `afterburner`        | 0.31, 0.065, 0.031 | 0.28, 0.056, 0.029 |
| `rocket-kerolox`     | 50, 14, 1.1        | 48, 13, 1.0        |
| `rocket-hydrolox`    | 13, 9.3, 28        | 12, 8.3, 25        |
| `rocket-methalox`    | 9.7, 4.2, 31       | 9.2, 4.0, 29       |
| `solid-booster`      | 39, 14, 2.3        | 46, 16, 2.8        |
| `plasma`             | 6.5, 65, 86        | 6.5, 65, 86        |

A burner that is only just lit is added up at about half what is drawn. It is a twentieth of full power by then.

**A line, not a point.** A point in the middle of a fighter's flame is 4 m from a tail that the flame touches. The light
from an even line on a matt surface has an exact form with no trigonometry: with A and B the ways from the point to its
two ends, `I (A/|A| + B/|B|) / (|A||B| + A·B)`. Two square roots more than a point light. The flame's thickness is added
in the square of both lengths, as if the point stood that far off the line, or metal at the lip would be lit without
end.

**A streak, not a spot.** Lit from that one direction, a smooth sea mirrors a round spot, up to 8 times brighter than
the flame's reflection at its brightest. So the highlight is worked out apart (`flameGlint.ts`), and three's lighting
model is called twice: once for the matt part, once for the highlight, each time throwing the other away, which the
shader compiler then drops. With `p(t)` the way to a point of the line and `v` the way to the eye, GGX is
`α² |h|⁴ / (π Q²)`, where `h = p + |p| v` and `Q` is `|h|²` with its part along the normal scaled by `α²`. Taking `|p|` as
straight in `t` from the point nearest the mirrored ray makes `Q` a quadratic, and the integral of `1 / Q²` is exact: one
arc tangent an engine. The rest of the reflection (Fresnel, shadowing, distance) is that of the brightest point. The
flame's thickness widens the lobe, `0.3 r²` fitted to a disc. Both engines have their own streak from the one light.

Against 48 point lights along both flames, on a sea of roughness 0.2 and 0.4, from the side and from astern: the same
energy to 3 %, the same peak to 4 %. In the numbers alone, roughness 0.15 and a grazing view are worse, up to a third
off, with the streak where it should be. A material with anisotropy or retroreflection, a clear coat, and materials that
are not physical (Phong, toon) keep the spot.

**One light for both engines.** A light is paid for by every lit pixel of the scene, so plumes within a plume's length of
each other are merged: the sum of their light, at its middle. A light midway between two engines would graze a fin on
the centreline and leave it dark, when each engine lights its own side of it. So the light also carries how far to each
side its engines are, `s`. With `a = N·L` to the middle and `b = |N·s|`, the mean of the two engines is `a` where the
surface faces both, `(a + b) / 2` where it faces one, and nothing past that. Moving the light by `t = 1 - a/b` of the way
to the engine the surface faces, at `1 - t/2` of its strength, gives exactly that: one more dot product, not a light.

Rendered against two separate lights, a fighter's fin gets the same light to three digits, the sea 5 m below 3 % more and
a wing's trailing edge 9 % less.

**What it costs the GPU.** A 1080p frame full of a lit material, on an RTX 3050 Ti Laptop, burners out of view: 0.75 ms with no
light of theirs, 1.18 with it, and 0.72 with the burners out, the whole light being behind a branch on its colour. One of
three's point lights is 0.09 ms there, so a lit burner costs about five. A software renderer had said two. Time it round the
whole frame: three's timestamps start again when an effect copies the frame, and then leave out all that was drawn before.

**Placed as the frame is drawn.** The other effects set their lights before the next frame, and predict where they will
be. Here three asks the light's node for its uniforms once every matrix of the frame is final, so the light is where its
nozzle is, at any speed. They are view space uniforms, worked out in double precision, so a planet sized scene is
steady; a headset's cameras get world ones, and turn them in the shader.

**What it costs the CPU.** Adding a plume up takes about 60 µs. It is done again only when the throttle has moved by a
thousandth, or the aircraft by 50 m of altitude or 5 m/s, and for two plumes a frame at most: a steady engine costs a few
additions, and a formation lighting its burners together spreads the work over a few frames. Nothing is allocated
otherwise.
