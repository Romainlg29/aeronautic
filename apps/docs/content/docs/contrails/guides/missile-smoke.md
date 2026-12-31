---
title: Missile smoke
description: "Trails from missiles' motors, which stay once the missile is gone."
---

`<MissileSmoke>` is the air missiles leave their smoke in. Put it once, in what
stands still, round every missile. Each missile has a `<MissileMotor>` at its
nozzle's exit:

```tsx
import { MissileMotor, MissileSmoke } from "@aeronautic/contrails/react";

<MissileSmoke altitudeMeters={5_000} relativeHumidity={0.5}>
  {missiles.map((missile) => (
    <Missile key={missile.id} {...missile}>
      <MissileMotor position={[0, 0, 1.5]} propellant="aluminized" />
    </Missile>
  ))}
</MissileSmoke>;
```

Move the missiles however your game does. The motor's place is read every frame,
and the smoke is laid along the path it takes.

## Launch, burn-out and impact

- **Launch.** A motor is lit when it mounts. For a missile still on its rail,
  give it `lit={false}` until it leaves.
- **Burn-out.** After `burnSeconds` the trail ends, and the missile coasts on
  without one.
- **Impact.** Unmount the missile, or set `lit` to false. The smoke stays,
  widens and thins for `smokeSeconds`, half a minute by default.

## What it burns

`propellant` is a name, or your own numbers over one of `MISSILE_PROPELLANT`:

| name           | what it leaves                                                         |
| -------------- | ---------------------------------------------------------------------- |
| `aluminized`   | Alumina, a third of what it burns: a dense white trail in any weather. |
| `reducedSmoke` | A hundredth in solids: a faint haze, and a contrail above about 9 km.  |
| `minimumSmoke` | Less again: next to nothing, and a contrail above about 10 km.         |

The rest is the motor: `propellantKilograms`, `burnSeconds`, `thrustNewtons` and
`nozzleDiameterMeters`. The defaults are a short range missile's, a
Sidewinder's. The more it burns a second the denser the trail, and the harder
it pushes the wider.

They can change as it burns. For a motor that boosts and then sustains, lower
`propellantKilograms` and `thrustNewtons` when it does: the smoke already laid
keeps what was burnt to lay it.

## A world that moves

The smoke stands still in the frame of the group `<MissileSmoke>` is. A game that
shifts its world to keep the camera near the origin shifts that group with it.
If the aircraft is held still and the world flows past, put it in what flows.

`windMetersPerSecond` carries it, in the world's axes.

To pause it with every other effect, use
[`<EffectClock>`](../../../core/guides/pausing/). Inside a `<FlightProvider>` it reads the altitude
and the day from the shared flight; `flight={null}` keeps to the props.

## How many at once

All the trails are one mesh and one draw call. `quality` sets how many there can be
and how fine they are: `high`, the default, holds 8 trails of 4,096 puffs. Past
that the oldest goes. For a salvo of small missiles, take more and coarser ones:

```tsx
<MissileSmoke quality={{ missiles: 24, puffs: 1024 }}>
```

## What it costs

A trail costs the screen it covers, drawn over itself many times. Smoke older
than 6 s is drawn with fewer, bigger puffs, down to a quarter as many, which is
hard to tell apart. `quality={{ thinningAfterSeconds: 3 }}` starts sooner, at the cost of
a beaded look up close, and
`Infinity`, as `ultra` has, never thins.

For many trails near the camera, draw them at half resolution, a quarter of the
pixels: put a [`<VolumePass>`](../../../core/guides/volume-pass/) round them.

## In a headset

It is drawn for both eyes in a WebXR session, with nothing to set. The
headset's frame cannot be read while it is drawn, so there the smoke is cut
where it meets a surface instead of fading into it. On a page it still fades.

With `reversedDepthBuffer`, three 0.187 leaves a WebGL headset's projections
unreversed, and far things are drawn over near ones, the smoke or not. Leave it
off in a headset, or reverse each eye's projection yourself.

## With a flame

The smoke has no fire in it. Put an
[`<Afterburner preset="solid-booster">`](../../../afterburner/start/introduction/)
beside the motor, with `nozzleRadiusMeters` at the missile's, and take it out
at burn-out.

## Without React

```ts
import { MissileSmoke } from "@aeronautic/contrails";

const smoke = new MissileSmoke({ altitudeMeters: 5_000 });

scene.add(smoke.mesh);

// As it leaves the rail: the missile, or an object at its nozzle
const motor = smoke.addMotor(nozzle, { propellant: "reducedSmoke" });

// When it hits, before its object is taken out or used again
motor.cut();
```

`smoke.state` has how many motors burn and how many trails are in the air,
`motor.condenses` whether this one leaves a contrail, and `smoke.clear()` takes
all the smoke away.

[How it works](../../how-it-works/missile-smoke/) has the physics, and what it
leaves out.
