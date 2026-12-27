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

## Lights

A fixed pool, always visible and dark when unused, as the countermeasures'.
