---
title: Trailing damage
description: "Where an aircraft is hit, how badly, and how its smoke trails."
---

Each `<DamagePoint>` is one place the aircraft is hit, at a `position` or on a
node of the model, its `target`:

```tsx
<Damage airspeedMetersPerSecond={200}>
  <DamagePoint target={nodes.Engine_L} smoke={1} fire={0.8} />
  <DamagePoint position={[3.4, 0, 2.6]} smoke={0.5} radiusMeters={0.25} />
</Damage>
```

| prop           | default | what it is                                       |
| -------------- | ------- | ------------------------------------------------ |
| `smoke`        | `1`     | How thick its smoke is, 0 to 1.                  |
| `fire`         | `0`     | How hard it burns, 0 to 1.                       |
| `radiusMeters` | `0.45`  | How big the hole is: the trail starts that wide. |

Without children there is one, an engine on fire: `<DamageDefaults>`.

## From an aircraft's health

Change the props as it is hit. The smoke already in the air stays as it left:

```tsx
<DamagePoint position={ENGINE} smoke={1 - health} fire={health < 0.3 ? 1 : 0} />
```

Take a point out and what it left still fades by itself. `clear()`, from the
ref or `useDamage`, takes it all away at once, for a respawn.

## Along the skin

Give the aircraft's [captured shape](../../../core/guides/captured-shapes/), and
the damage follows its surface. A hit is moved onto the skin, and the smoke and
the flames run along the wing or the body, on the side that is hit, to where the
air leaves it:

```tsx
<Damage capture={capture}>
  <DamagePoint position={[-3, 0, -0.5]} fire={0.7} radiusMeters={0.3} />
  <DamagePoint target={nodes.Engine_L} fire={1} onSkin={false} />
</Damage>
```

`capture` is what core's `readCapture` gives. `<Damage>` has to sit where the
model it was captured from does, as beside a `<primitive>` in the same group.

`onSkin={false}` leaves a point where it is, for a nozzle: its fire comes out of
the hole. A hit more than a meter from the skin stays where it is too. Fins and
tailplanes are not in the captured surface, so smoke does not follow them.

## The trail

| prop                  | default | what it is                                             |
| --------------------- | ------- | ------------------------------------------------------ |
| `smokeSeconds`        | `6`     | How long the smoke stays: at 200 m/s, 1.2 km of trail. |
| `spreadMeters`        | `2.6`   | How wide it has grown a second after it left.          |
| `flameLengthMeters`   | `9`     | How long the flames are at speed.                      |
| `riseMetersPerSecond` | `3`     | How fast the smoke climbs.                             |

The air sweeps it back at `airspeedMetersPerSecond`, turned by
`angleOfAttackRadians` and `sideslipRadians`. Inside a
[`<FlightProvider>`](../../../core/guides/one-flight/) the shared flight gives
all three. At rest the smoke and the flames go straight up. There is no wind to
give: the airspeed is through the air, so the smoke already goes with it.

## How much is drawn

| quality  | trails | puffs each | flames each | point lights |
| -------- | ------ | ---------- | ----------- | ------------ |
| `low`    | 2      | 60         | 6           | 0            |
| `medium` | 4      | 100        | 9           | 1            |
| `high`   | 6      | 160        | 12          | 1            |
| `ultra`  | 8      | 260        | 16          | 2            |

A trail's puffs are shared over `smokeSeconds`: a longer one at the same
quality has longer puffs. Past the most trails, smoke whose point is out goes
first.
