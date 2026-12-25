---
title: Introduction
description: "What @aeronautic/rotor draws, what drives it, and what it needs."
---

`@aeronautic/rotor` draws what a helicopter's rotor does to the air and the
ground, in [React Three Fiber](https://r3f.docs.pmnd.rs) and three.js, in TSL
for three's `WebGPURenderer`:

- **The blades**, as a camera's shutter sees them: still, streaked or a disc,
  by how far they turn while it is open.
- **The tips' vortices**, one winding down from each blade, white where the
  air is moist enough to condense in its core.
- **The dust, sand, snow or sea spray** the downwash lifts where it runs out
  along the ground, rises, and is drawn back down through the disc: brownout,
  whiteout and the ring of spray under a hover.

## What drives it

The disc loading: what the rotor holds up over the area it sweeps. That sets
how fast it pushes the air down, so how fast the air runs out along the
ground, and so what of the ground it lifts. Each dial is a physical quantity in
SI units, and a prop of its own:

- **The rotor**: its radius, blades, chord, coning, and the mass it holds up.
- **The flight**: how fast it turns, the airspeed and the load factor.
- **The air**: altitude, temperature and humidity.
- **The ground**: how high it is, what it is made of, and the wind.
- **The light**: the sun, the sky, and the camera's shutter.

## Requirements

- React 19, React Three Fiber 9 (or 10), three 0.187.
- A `WebGPURenderer`. It falls back to WebGL 2 by itself where WebGPU is
  missing. The classic `WebGLRenderer` is **not** supported.
- A world whose +Y is up, in metres.

Inside a [`<FlightProvider>`](../../../core/guides/one-flight/) from
`@aeronautic/core`, it reads the airspeed, the angles, the load factor and the
day from the shared flight.

Next, [install it](../installation/).
