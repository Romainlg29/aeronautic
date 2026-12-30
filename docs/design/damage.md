# Why `@aeronautic/damage` is built as it is

## The numbers are artistic

The roadmap asks each package to say where every number comes from. For this
one the answer is: from looking at it. The effects are meant to
look good rather than to be accurate, so sizes, colours, brightness and
times were set by eye against rendered pictures, by day and by night, and no
source on explosives, weapons or fires was used. Do not add one, and do not
present a default as a measurement.

The names still spell their units, as everywhere, so an app can mix this with
the measured packages. `fireBrightness` is in the scene's own units rather than
cd/m²: there is no luminance behind it to expose.

## Why one package

Both effects are the same puffs under the same light, and an app that wants one
usually wants the other. Contrails' puffs are no use here: they are Gaussians
of ice, lit as a cloud too thin to have a surface. Soot is the opposite, nearly
all surface.

## The puff

- **An impostor, not a march.** Each pixel is shaded once, at the front of the
  ball, with four reads of a baked volume. A march would light the inside,
  which opaque smoke hides.
- **The noise** is inverted cellular noise at three octaves, 48³ texels of one
  byte, baked once on the CPU. Gradient noise gave wisps, not billows. It is
  read at two scales whose ratio, 2.63, keeps the tile from showing.
- **The noise is turned to world axes**, so billows stay put as the camera
  goes round. It would swim on the screen otherwise.
- **Long puffs.** At 200 m/s a trail's puffs leave 7.5 m apart and start under
  a metre wide. Round ones leave a string of beads. Each is stretched to the
  next, and fades over its ends: without that, the overlap at each joint showed
  as a dark ball; faded across the whole end, as a gap.
- **A glow** (the flash, the sparks) is a puff with a negative erosion. The
  shader tells them apart by that sign, which keeps one material and one draw.
- **Positions are sent in view space**, worked out in doubles on the CPU: far
  from the world's origin, floats shake.
- **Sorting** is by each puff's middle, with core's `DepthSort`. The mesh is
  sorted among the other effects from the middle of what the camera sees of it
  ([core.md](core.md), "Which effect is in front"). Long puffs that cross could pop, but in
  a trail they do not cross.

## The explosion

It is a pure function of its age and seed. That costs a few hundred hashes a
frame and saves all the state: replays, slow motion and the picture checks come
free.

## The trail

Puffs are kept in the air's frame, less how far the air has moved, as the
countermeasures' smoke is, so an aircraft that stays at the origin and one that
crosses the scene leave the same trail. That is why there is no wind setting: the
airspeed is through the air, whatever the air does. The ring's length is the quality's, and
the time between puffs follows from `smokeSeconds`, so a setting never
allocates.

The smoke spreads less when the aircraft is slow. At rest nothing carries it
off, and at the full spread it buried the aircraft.

## The skin

With a shape from core's `readCapture`, a hit is moved onto the aircraft's
surface, and what comes out of it follows that surface to where the air leaves
it.

- **The surface comes from the file's two tables**, read as two solids. The
  wing is a plate, thickest in its middle and sharp at both edges. The body's
  cross-section is a superellipse as wide and as high as the table says, its
  power chosen to fill the area the table gives: an ellipse for a round body, a
  box with round corners for a fighter's. No mesh is read, so it costs the same
  for any model, and one file does for every aircraft of its kind.
- **Fins and tailplanes are not in it**, as the file does not hold their
  surfaces. A hit over a metre from the skin stays where it was put, and trails
  as without a shape. `onSkin: false` does it for a nozzle, whose fire has to
  come out of the hole and not of the body round it.
- **The way along it** is found again each frame, for each point: up to 40
  steps down the air, each put back on the skin, without the part of the air's
  way that goes into it: a whole step came out on the other side of a thin wing. It ends where the skin falls
  away by more than 30° from the air, which is a trailing edge, the tail, or a
  wing's top when the air comes from below. Pushing out only what is inside the
  aircraft was not enough: smoke over a body that narrows left it at once.
- **Smoke is laid twice.** At 200 m/s the puffs a trail keeps leave 7.5 m
  apart, longer than a wing's chord, and cannot bend with it. Six stretches are
  laid along the skin each frame, and the trail starts where they end.
- **The smoke is thin over a fire's root**: laid along the skin it hid the
  flames. The flames no longer reach ahead of the hole, as a tongue half its
  length ahead came out under the leading edge.

## Which part is hit

`readHitMap` reads which part a round or a fragment reaches from a file captured ahead of time: see
[hit-map.md](hit-map.md). It is geometry alone. What a hit does to a part is the app's to decide, and none
of the package's numbers says.

## An aircraft that blows up

`explode({ aircraft })` takes the reach from the aircraft's longest side, 0.7 of
it: 11.8 m on the docs' fighter, by eye the default's 12 m. The pieces and the
sparks start from 32 places drawn over the wings and the body, two in three on
the wings, and are thrown away from the middle, so none crosses the fireball.
The places are laid once, as it goes off; the rest stays a function of its age.

## Lights

A fixed pool, always visible and dark when unused, as the countermeasures'.
