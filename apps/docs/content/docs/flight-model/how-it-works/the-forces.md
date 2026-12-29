---
title: The forces
description: "Lift, drag and moments, strip by strip."
---

The wing, tail and fins are cut into strips. Each meets its own air: the
aircraft's speed, plus what its turn adds where the strip is. Its angle to that
air gives its force, and the force times where it acts gives the moment.

That is where the damping comes from. Roll, and the wing going down meets the
air at a greater angle and lifts more. Yaw, and the fin is blown back. Nothing
says "roll damping" anywhere.

## Lift

Below the speed of sound the wing's lift is
[wing-vapor's](../../../wing-vapor/how-it-works/the-air/): DATCOM's lift slope,
and Polhamus's suction analogy for the vortices off a swept, sharp edge. It is
spread along the span by the loading a vortex lattice gives the measured wing.

Past the stall the attached lift comes apart as Kirchhoff's flow does, and goes
over to a flat plate's across the wind, which still lifts well: an F-16 lifts
the most at 35 degrees.

A tail behind the wing flies in its downwash.

## Drag

- **Friction** on everything the air wets, by the equivalent skin friction
  method: the skin's area times 0.0035 for a fighter. The area is estimated
  from the silhouettes above and beside.
- **Drag due to lift** isn't a formula of its own. A sharp edge gives no
  suction, so its force leans back with the wing, and that is the drag. A round
  edge keeps its suction, and a thin fighter's half of it, up to 12 degrees.
- **Waves**, past the speed of sound: see [the next page](../faster-than-sound/).

On the docs' fighter the wing and body come to a lift-to-drag of about 10 at
cruise, where `@aeronautic/contrails` assumes 9 for a fighter.

## The body

It pushes sideways in a slip, and a long body turns broadside to the wind by
itself: Munk's moment, from its volume. The fins are there to beat it.
