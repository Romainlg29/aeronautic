---
title: Introduction
description: "What @aeronautic/hud draws, what drives it, and what it needs."
---

`@aeronautic/hud` draws a cockpit's head-up display, in
[React Three Fiber](https://r3f.docs.pmnd.rs) and three.js, in TSL for three's
`WebGPURenderer`:

- **The pitch ladder**, its horizon on the world's and each rung where that
  angle is.
- **The flight path marker**, on what the aircraft will fly into.
- **Scales** for the airspeed, the altitude, the heading and the bank.
- **Numbers**: the load factor and the most it has been, the Mach number, the
  angle of attack.
- **An approach bracket**, once the gear is down.

It is a display to fly by. It has no weapon symbols.

## What drives it

The attitude is how the aircraft is turned in the scene. The rest is the shared
[flight](../../../core/guides/one-flight/): the airspeed, the altitude, the load
factor, and the angles that put the flight path under the nose.

The strokes are as wide, as bright and as green as a real HUD's, and they are at
infinity, so they lie on the world wherever the head is. See
[collimation](../../how-it-works/collimation/).

## Requirements

- React 19, React Three Fiber 9 (or 10), three 0.187.
- A `WebGPURenderer`. It falls back to WebGL 2 by itself where WebGPU is
  missing. The classic `WebGLRenderer` is **not** supported.

For numbers over the page rather than in the cockpit, HTML and
[`useFlight`](../../../core/guides/reading-it/) are enough.

Next, [install it](../installation/).
