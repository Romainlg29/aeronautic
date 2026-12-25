---
title: Introduction
description: "What @aeronautic/damage draws, and why its numbers are artistic."
---

`@aeronautic/damage` draws two game-style effects, in
[React Three Fiber](https://r3f.docs.pmnd.rs) and three.js, in TSL for three's
`WebGPURenderer`:

- **`<Explosions>`**: a flash, a fireball that cools into billowing smoke,
  burning pieces thrown out of it, and sparks.
- **`<Damage>`**: smoke and fire trailing from wherever an aircraft is hit,
  swept back by the air it flies through.

## Artistic, not accurate

The other `@aeronautic` packages work their look out from physics and
measured data. This one does not. **Every size, colour, brightness and time
here was chosen by eye**, to look good in a game or a film. None of it
describes a real explosive, weapon or fire, and nothing should be concluded
from it. Each is a setting, so change what you like.

What it does share with the others is the flight, which sweeps the smoke back,
and the sun's and the sky's light on it.

## Requirements

- React 19, React Three Fiber 9 (or 10), three 0.187.
- A `WebGPURenderer`. It falls back to WebGL 2 by itself where WebGPU is
  missing. The classic `WebGLRenderer` is **not** supported.

Next, [install it](../installation/).
