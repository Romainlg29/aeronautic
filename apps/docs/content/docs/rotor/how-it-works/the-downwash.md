---
title: The downwash
description: "From the weight on the disc to the wind along the ground."
---

## Through the disc

A rotor holds itself up by pushing air down. Momentum theory gives how fast: a
hover's induced velocity is √(T / 2ρA), 12.3 m/s for eight tonnes on a disc
8.18 m in radius, and twice that in the wake below. Flying along, the rotor
meets more air and pushes each kilogram less, by Glauert's relation.

What it lifts with is the weight times the load factor, and no more than its
blades can give: C_T over the solidity stops at 0.15, about where they stall.

## Along the ground

The wake strikes the ground, turns, and runs out as a wall jet. Its peak speed
falls as r^-1.143 and its height grows as r^1.028, the exponents of the FAA's
rotorwash model. It starts at √2 radii out, as high there as the momentum of
the thrust asks.

- **Near the ground** the air through the disc slows, by the same report's
  1 - 0.9 e^(-2h/R).
- **From high up** the jet has taken in the air round it and slowed, past four
  of its own widths.
- **In forward flight** the wake leans back by the airspeed over its own speed,
  strikes the ground aft, and only its upright share turns outward.

## In again from above

The wall jet draws the air over it down into itself, and the disc draws in the
air round it. Dust that has risen beside the rotor is pulled over it and down
through it again. That is what closes a brownout round the cockpit.

`rotor.airVelocityAt()` is all of this at a point, with the wind.

## What it leaves out

The outwash's pulses as each tip vortex strikes the ground, a second rotor's
outwash meeting the first, the fuselage's own wake, and any slope or obstacle.
