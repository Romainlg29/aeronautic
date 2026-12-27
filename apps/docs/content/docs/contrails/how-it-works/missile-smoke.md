---
title: Missile smoke
description: "What a solid motor leaves in the air, how it widens, and what is left out."
---

A missile's trail is two things at once: the solids its propellant burns to, and
its exhaust's water where the air is cold enough to condense it.

## The solids

Aluminium in the propellant burns to alumina, 1.89 times its mass. With 18 % of
aluminium, each kilogram burnt leaves 0.34 kg of it, in particles about a micron
across that scatter nearly all the light they stop. A metre of trail holds what
was burnt over it, the burn rate over the speed: at 5.2 kg/s and 700 m/s, 7.4 g
of propellant and 2.5 g of alumina. That stops about half the light through the
trail after a second. A reduced-smoke motor has no aluminium, and leaves a
thirtieth of that.

## The width

A motor pushing with `T` at a speed `U` leaves `T / U` of momentum in each metre
of air. That stirs the smoke as any round wake is stirred, and the wake spreads as
its age to the 1/3:

```
σ³ = 3 (T / U) t / (2π R_T ρ),   R_T = 14.1
```

`σ` is 0.8 m after a second at sea level, and only twice that after eight. Thinner
air is pushed further, so the trail is wider up high. Over tens of seconds the
air's own turbulence takes over, adding `½ ε t³` to `σ²`.

## The water

The exhaust mixes with the air inside that width. Its water condenses, then
freezes, by the same [criterion](../forming/) as a jet's: from about 9 km up on a
standard day for a reduced-smoke motor. An aluminized one needs it colder, since
the aluminium brings heat and no water.

## The trail

The nozzle's place is recorded every frame while the motor burns, in the frame of
the air. Each [puff](../drawing-it/) is laid where the nozzle was at its age ago,
with what was burnt there. Nothing about the missile is read once it is out, so it
can be gone. Puffs are laid from the camera's place, so a trail a planet's radius
from the origin is as steady as one beside it.

## What it leaves out

- **Secondary smoke in damp air.** A perchlorate motor's hydrogen chloride draws
  droplets out of air much warmer than a contrail's. Down low on a cold, wet
  day a reduced-smoke motor trails more than it does here.
- **The flame's light on the smoke**, brightest at night.
- **Cloud on a launch pad.** Below 20 m/s the smoke is laid as if at 20.
- **Measured optics.** The particles' size and how much they absorb are estimates,
  and the numbers to replace first if you have better.
