---
title: The look
description: "Colours, brightness and the light on the smoke."
---

`<Explosions>` and `<Damage>` take the same props for how they look, every
default chosen by eye. Colours are linear.

| prop              | default                     | what it is                                               |
| ----------------- | --------------------------- | -------------------------------------------------------- |
| `fireColor`       | `[1, 0.27, 0.035]`          | The fire. Its core is paler and its edges redder.        |
| `fireBrightness`  | `6`                         | Its core, in the scene's units. Over 1 it blooms.        |
| `smokeColor`      | `[0.045, 0.042, 0.04]`      | Fresh smoke.                                             |
| `fadedSmokeColor` | `[0.24, 0.235, 0.23]`       | What it fades to as it thins.                            |
| `smokeOpacity`    | `1`                         | How much the smoke hides.                                |
| `lightIntensity`  | `4000`, `40` for `<Damage>` | The fire's light on the scene, a point light in candela. |
| `sunDirection`    | `[0.4, 0.8, 0.3]`           | Towards the sun, in the world.                           |
| `sunColor`        | `[1, 0.96, 0.9]`            | And `sunIntensity`, `3`.                                 |
| `skyColor`        | `[0.55, 0.68, 0.9]`         | And `skyIntensity`, `1`.                                 |

The sun and the sky are the same props as the contrails' and the vapor's, so
one set of values lights them all. At night bring both intensities down, or
the smoke glows against the dark:

```tsx
<Explosions sunIntensity={0.6} skyIntensity={0.15} />
```

White smoke, for a coolant leak, and a green fire, for a game:

```tsx
<Damage smokeColor={[0.7, 0.7, 0.7]} fadedSmokeColor={[0.8, 0.8, 0.8]} />
<Explosions fireColor={[0.1, 1, 0.2]} />
```

To pause them with your game, or slow every effect at once, use
[`<EffectClock>`](../../../core/guides/pausing/); their own `timeScale` slows one
alone.

The scene's fog fades both. Inside [`<Volumes>`](../../../core/guides/volumes/)
they are drawn at its lower resolution, which is the first thing to try when
smoke fills the screen.
