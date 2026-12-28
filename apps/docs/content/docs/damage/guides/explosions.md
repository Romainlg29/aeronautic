---
title: Explosions
description: "Setting them off, their size and timing, and what carries them."
---

`explode()` sets one off, from the ref or from a child's hook:

```tsx
const Barrel = () => {
  const explode = useExplosions((state) => state.explode);

  return (
    <mesh onClick={(event) => explode({ position: event.point.toArray() })} />
  );
};
```

| field                     | default   | what it is                                         |
| ------------------------- | --------- | -------------------------------------------------- |
| `position`                | `[0,0,0]` | Where, in the group's frame, metres.               |
| `aircraft`                | none      | What blows up, as below.                           |
| `scale`                   | `1`       | How big, against `radiusMeters`.                   |
| `velocityMetersPerSecond` | `[0,0,0]` | How fast what blew up was going, world axes.       |
| `seed`                    | random    | The same seed is the same explosion, for a replay. |

## Its shape

These are props of `<Explosions>`, all chosen by eye:

| prop                  | default   | what it is                                           |
| --------------------- | --------- | ---------------------------------------------------- |
| `radiusMeters`        | `12`      | How far the fireball reaches.                        |
| `flashSeconds`        | `0.22`    | How long the flash lasts.                            |
| `flashBrightness`     | `2.5`     | The flash against the fire. 0 for none.              |
| `fireSeconds`         | `1.7`     | How long before it is all smoke.                     |
| `smokeSeconds`        | `9`       | How long the smoke stays.                            |
| `riseMetersPerSecond` | `3`       | How fast the smoke climbs.                           |
| `slowSeconds`         | `0.7`     | How long the velocity it was given takes to die off. |
| `windMetersPerSecond` | `[0,0,0]` | How the air moves in the scene, world axes.          |
| `timeScale`           | `1`       | Slow motion below 1.                                 |

## An aircraft that blows up

Give the explosion the aircraft's velocity, and it carries on before it slows:

```tsx
explosions.current?.explode({
  position: jet.position.toArray(),
  velocityMetersPerSecond: [0, 0, -200],
});
```

With its [captured shape](../../../core/guides/captured-shapes/), the explosion
is the aircraft's own. The fireball is sized to it in place of `radiusMeters`,
and the burning pieces and the sparks come off its wings and its body, as it was
banked at that moment:

```tsx
explosions.current?.explode({
  aircraft: { object: jet, capture },
  velocityMetersPerSecond: [0, 0, -200],
});
jet.visible = false;
```

`object` is the model the shape was captured from. `position` can be left out:
it is the aircraft's middle.

If your aircraft stays at the origin and the world goes by, set
`windMetersPerSecond` to the airspeed, backwards, so the air takes the smoke
away.

## Many at once

`quality` caps how many there are, the oldest going first, and what each is
made of:

| quality  | explosions | puffs | debris | sparks | point lights |
| -------- | ---------- | ----- | ------ | ------ | ------------ |
| `low`    | 4          | 14    | 3      | 8      | 0            |
| `medium` | 6          | 22    | 5      | 16     | 1            |
| `high`   | 8          | 32    | 7      | 28     | 1            |
| `ultra`  | 16         | 48    | 10     | 48     | 2            |

Any field can be given over `high`: `quality={{ debris: 0 }}`. One
`<Explosions>` for the whole scene draws them all in one call.
