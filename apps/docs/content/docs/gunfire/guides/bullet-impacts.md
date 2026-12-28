---
title: Bullet impacts
description: "Sparks from metal, dust from soil and splashes from water, where your app says a round hit."
---

`<BulletImpacts>` draws what a round knocks out of what it hits. Your app finds
the hits, with its own ray cast or its own physics, and gives each to `hit()`.
Put one in the scene, not in an aircraft: what is thrown out stays behind.

## Stopping the rounds

Rounds go through everything until `<Gunfire>` is given `stopRound`. It is
called every frame for each round, glowing or not, with the stretch it has just
flown, two points in the world. Return `true` and the round ends there:

```tsx
import {
  BulletImpacts,
  Gunfire,
  type BulletImpactsHandle,
} from "@aeronautic/gunfire/react";
import { useCallback, useRef } from "react";
import { Vector3 } from "three";

const point = new Vector3();

/** A gun over flat ground, at a height of 0. */
export const Strafing = () => {
  const impacts = useRef<BulletImpactsHandle>(null);

  const stopRound = useCallback((from: Vector3, to: Vector3) => {
    if (from.y < 0 || to.y >= 0) return false;

    point.lerpVectors(from, to, from.y / (from.y - to.y));
    impacts.current?.hit({ surface: "soil", position: point.toArray() });

    return true;
  }, []);

  return (
    <>
      <group position={[0, 300, 0]} rotation-x={-0.3}>
        <Gunfire stopRound={stopRound} />
      </group>
      <BulletImpacts ref={impacts} />
    </>
  );
};
```

Ordinary rounds do not glow: only tracers do, one round in five by default. For
a gun loaded without any, give `tracerEvery={0}`. Nothing is then seen in the
air, and every round still hits.

A round is followed for `tracerSeconds`, 2 by default. Raise it for hits further
off.

`stopRound` runs for each round every frame, up to some 80 a muzzle in a long
burst, so test cheap shapes first, and
copy the two points if you keep them: they are written again.

## What a hit says

| field                     | default     | what it is                                      |
| ------------------------- | ----------- | ----------------------------------------------- |
| `surface`                 |             | `"metal"`, `"soil"` or `"water"`                |
| `position`                | `[0, 0, 0]` | Where, metres, in the group's frame             |
| `normal`                  | `[0, 1, 0]` | Which way the surface faces                     |
| `direction`               | straight in | Which way the round flew: the sparks glance off |
| `object`                  | the group   | Whose frame those three are in                  |
| `velocityMetersPerSecond` | `[0, 0, 0]` | How fast what was hit is going, world axes      |
| `scale`                   | 1           | How big, against the settings' sizes            |

## An aircraft, hit

Give `object`, and the hit is read in the aircraft's own frame. With its
velocity, the sparks start out with it and fall behind. The same position places
a [`<DamagePoint>`](../../../damage/guides/trailing-damage/), so one hit makes both
the sparks and the smoke that follows:

```tsx
impacts.hit({
  surface: "metal",
  object: jet,
  position: [3.4, 0.05, 2.6],
  velocityMetersPerSecond: [0, 0, -200],
});

damage.addPoint({ at: [3.4, 0.05, 2.6], smoke: 0.6 });
```

## How they look

Like the gun's, these defaults are visual estimates. Each is a prop.

| prop                        | default              | what it changes                  |
| --------------------------- | -------------------- | -------------------------------- |
| `hitFlashCandelas`          | 6000                 | How bright the flash on metal is |
| `hitFlashSeconds`           | 0.05                 | How long it lasts                |
| `hitFlashRadiusMeters`      | 0.12                 | How wide it is                   |
| `sparkCandelas`             | 60                   | How bright each spark is         |
| `sparkSeconds`              | 0.5                  | How long they last               |
| `sparkSpeedMetersPerSecond` | 45                   | How fast they leave              |
| `sparkTemperatureKelvin`    | 2300                 | Their colour, and the flash's    |
| `puffSquareMeters`          | 0.5                  | How thick the smoke on metal is  |
| `dustHeightMeters`          | 3                    | How high the dust goes           |
| `dustSeconds`               | 3                    | How long it stays                |
| `dustSquareMeters`          | 7                    | How thick it is                  |
| `dustColor`                 | `[0.45, 0.32, 0.18]` | The soil's colour, linear        |
| `splashHeightMeters`        | 4                    | How high the water goes          |
| `splashSquareMeters`        | 4                    | How thick it is                  |
| `splashColor`               | `[0.9, 0.93, 0.95]`  | The spray's colour, linear       |
| `windMetersPerSecond`       | `[0, 0, 0]`          | Which way the air carries it     |
| `shutterSeconds`            | 1/60                 | How long the sparks' streaks are |

For sand or snow, change `dustColor`. The sun and the sky light the dust and the
water through `sunDirection`, `sunIntensity` and `skyIntensity`. Unlike the
gun's smoke, they start lit for the day: turn both down for the night. The sparks
have the gun's `exposure`.

## The cost

`quality` caps the sparks and the jets in the air, and says how many each hit
throws. All the hits are three draws, however many there are.

Try them in [the example](../../examples/bullet-impacts/).
