---
title: Introduction
description: "What @aeronautic/tires draws, what drives it, and what it needs."
---

`@aeronautic/tires` draws what an aircraft's tires do to the runway and the
air over it, in [React Three Fiber](https://r3f.docs.pmnd.rs) and three.js, in
TSL for three's `WebGPURenderer`:

- **Touchdown smoke**: a wheel comes down not turning. The runway drags the
  tread until it keeps up, in about a tenth of a second, and the rubber that
  costs goes up as smoke.
- **Spray**: on a wet runway each tire throws the water in its way out to
  both sides, in drops that fall back and mist that hangs behind.
- **Hydroplaning**: in deep water, above the speed its pressure sets, a tire
  rides on the water. It does not smoke, and its wheel is slow to turn.

## What drives it

You move the aircraft, and say where its wheels and the ground are. The rest
follows:

- **How much smoke** is the wheel's inertia and the landing speed: twice the
  speed is four times the smoke. The load only sets how quickly it is made.
- **How much spray** is the water's depth, the tire's width and the speed.
- **Where it goes** is the speed it left at, the air's drag, the wind and the
  turbulence.

A few numbers are estimates, for want of a measurement. They are listed with
the sources in [how it works](../../how-it-works/the-smoke/).

## Requirements

- React 19, React Three Fiber 9 (or 10), three 0.187.
- A `WebGPURenderer`. It falls back to WebGL 2 by itself where WebGPU is
  missing. The classic `WebGLRenderer` is **not** supported.

It pairs with the other `@aeronautic` packages on the same aircraft, but needs
none of them. Inside a [`<FlightProvider>`](../../../core/guides/one-flight/)
from `@aeronautic/core`, it reads the air's density from the shared flight.

Next, [install it](../installation/).
