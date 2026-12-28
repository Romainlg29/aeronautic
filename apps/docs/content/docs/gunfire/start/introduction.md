---
title: Introduction
description: "What @aeronautic/gunfire draws, what drives it, and what it needs."
---

`@aeronautic/gunfire` draws an aircraft's gun firing, in
[React Three Fiber](https://r3f.docs.pmnd.rs) and three.js, in TSL for three's
`WebGPURenderer`:

- **The muzzle flash**: a ball and a tongue of light each round, flickering as
  the rate beats against the frames, and lighting the airframe.
- **The tracers**: one round in five by default, streaked over the time the
  shutter is open, slowing, falling and burning out.
- **The smoke**: left in the air along the path the muzzle flew, spreading in
  its turbulence, lit by the sun and the sky.
- **The impacts**: sparks from metal, dust from soil and splashes from water,
  where your app says a round hit.
- **Glare**: the eye's own scatter round each light, as CIE 146 gives it,
  dimmed and reddened by the haze.

## The defaults are visual estimates

The other `@aeronautic` packages say where each number comes from. This one
can't: its brightnesses, sizes, speeds and times are **chosen by eye**, and are
not a real gun's. They are in physical units so that they share an exposure and
an air with the other effects. [Change any of them](../../guides/the-look/).

What is worked out: the tracers' path once they have left, the haze, the glare,
and how the smoke spreads.

## What it leaves out

It finds no hits: your app does, and [says so](../../guides/bullet-impacts/). Only
the tracers are flown, not the rounds between them. The flash does not light the smoke. The smoke goes straight back from the muzzle, through
the airframe if it is in the way.

## Requirements

- React 19, React Three Fiber 9 (or 10), three 0.187.
- A `WebGPURenderer`. It falls back to WebGL 2 by itself where WebGPU is
  missing. The classic `WebGLRenderer` is **not** supported.

Inside a [`<FlightProvider>`](../../../core/guides/one-flight/) from
`@aeronautic/core`, it reads the airspeed, the angles and the altitude from the
shared flight.

Next, [install it](../installation/).
