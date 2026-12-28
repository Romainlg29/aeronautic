---
title: The look
description: "Every setting of the flash, the tracers and the smoke, and what it changes."
---

Every setting is a prop of `<Gunfire>`. Their defaults are visual estimates, not
measurements, so set them by what you see.

## The rate

`roundsPerMinute` is each muzzle's. `tracerEvery` is one round in how many that
is drawn: 1 draws them all, 0 none, for a gun
loaded without tracers. Ordinary rounds do not glow.

## The tracers

| prop                         | default          | what it changes                                |
| ---------------------------- | ---------------- | ---------------------------------------------- |
| `tracerSpeedMetersPerSecond` | 1000             | How fast they leave, over the aircraft's speed |
| `tracerHalfSpeedSeconds`     | 2                | How soon the air slows them                    |
| `tracerSeconds`              | 2                | How long they burn                             |
| `tracerCandelas`             | 200              | How bright they are                            |
| `tracerColor`                | `[1, 0.3, 0.08]` | Their colour, linear                           |
| `tracerRadiusMeters`         | 0.012            | How wide their light is                        |
| `dispersionRadians`          | 0.002            | How far they scatter off the aim               |
| `shutterSeconds`             | 1/250            | How long their streak is                       |

A tracer is a small bright point. A streak is what it covers past the aircraft
while the shutter is open: 4 m at the default, a short dash. At a sixtieth the
streaks join from one frame to the next at 60 frames a second, as in video shot
at night. The shutter keeps real time, so in slow motion the streaks shorten to
points, as on a high-speed camera.

## The flash

| prop                     | default | what it changes                 |
| ------------------------ | ------- | ------------------------------- |
| `flashSeconds`           | 0.004   | How long each round's lasts     |
| `flashCandelas`          | 20,000  | How bright it is while it lasts |
| `flashTemperatureKelvin` | 2400    | Its colour: hotter is whiter    |
| `flashLengthMeters`      | 1.2     | How far it reaches              |
| `flashRadiusMeters`      | 0.16    | How wide it is                  |

A frame draws the flash at the share of the frame it was lit for. Longer flashes
flicker less.

## The smoke

`smokeSquareMetersPerSecond` is how much light a second of fire's smoke stops:
double it for twice the smoke, or give 0 for none. A faster aircraft spreads it
thinner. `smokeRadiusMeters` is how wide it starts, and
`turbulenceSquareMetersPerCubicSecond` how fast it spreads. Give no wind: the
airspeed is through the air, so the smoke already goes with it.

Only the sun and the sky light it, through `sunDirection`, `sunIntensity` and
`skyIntensity`, in the scene's light units. Both are 0 by default, for the
night: by day, give them, or the smoke is black.

## The exposure

The lights are in candela and the scene's light in cd/m²: `exposure` is the
number one cd/m² is drawn as. `exposureEv100` from `@aeronautic/core` gives it
from a camera's exposure value. The default is EV 8, dusk.

## Pausing

`timeScale` slows or holds the guns alone. To hold every effect with your game,
use [`<EffectClock>`](../../../core/guides/pausing/).

## The cost

`quality` caps the tracers and the lengths of smoke, and says how many muzzles
light the scene: `"low"`, `"medium"`, `"high"` (the default) and `"ultra"`, or
the fields. Each light costs every lit pixel of the scene, so `low` has none.

Next, [on a model](../on-a-model/).
