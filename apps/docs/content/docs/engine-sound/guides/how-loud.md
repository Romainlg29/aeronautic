---
title: How loud
description: "From the decibels of a jet to what a speaker can play."
---

A fighter in reheat is some 145 dB at 25 m, and one idling a kilometre off is
about 60. No speaker plays that range, and nobody would want it to. Three props of
`<EngineSound>` say how it is brought down:

- **`volume`**, 1 by default: everything, up or down.
- **`fullScaleDecibels`**, 140 by default: how loud a sound plays as loud as the
  speakers go.
- **`adaptation`**, 0.5 by default: how much of the difference between loud and
  faint is taken out, as the ear does, and whoever sets a recorder's gain. At 0
  the levels are the real ones, and an idling engine is lost.

```tsx
// Heard from far off: let the faint be louder
<EngineSound fullScaleDecibels={120} adaptation={0.6} />
```

To see what is really there, read `soundPressureDecibels` from the ref, or from
`useEngineSound()` inside. It is the sound pressure at the camera, before any of
the three:

```tsx
const Meter = () => {
  const sound = useEngineSound();

  useFrame(() => console.log(sound.soundPressureDecibels, sound.delaySeconds));

  return null;
};
```

`delaySeconds` is how long ago what is heard now left the aircraft, or -1 when
nothing has reached the camera.

## Pausing

It is silent while your game is paused with
[`<EffectClock>`](../../../core/guides/pausing/), or with its own `timeScale` at 0,
and goes on from where it was. In slow motion the pitch is still the real one.

## Several engines

Two engines of one `<EngineSound>` share their level. Two aircraft are two
`<EngineSound>`s, which add up: for a formation, lower `volume`.
