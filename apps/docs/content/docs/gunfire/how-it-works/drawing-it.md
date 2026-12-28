---
title: Drawing it
description: "How the flash, the tracers and the smoke are drawn as one shape."
---

A tracer over an open shutter, a flash's tongue and a length of smoke are the
same thing to draw: a soft ball swept from one point to another.

## One shape

Across its line, the shape is a Gaussian. Along it, it is the difference of two
error functions, over the length the eye sees. Two laid end to end add up to
exactly the one line they make, so a smoke trail has no beads where its lengths
meet. Seen end on, it comes down to a round ball with all its light in it.

Each is one quad, all of a kind in one draw. A light is added over what is
behind. Smoke hides it too, by `1 - exp(-depth)`.

## The tracers' path

A round slows with its speed squared, so its speed is `v / (1 + t / T)`, `T`
being `tracerHalfSpeedSeconds`, and it has gone `v T ln(1 + t / T)`. It falls by
`½ g t²`. Nothing is stepped, so a slow frame bends no path.

## The flash's flicker

A flash is shorter than a frame. Each frame is given the share of it that was
lit, so most rates flicker on a 60 Hz screen, as they do on film. Its reach
varies from round to round.

## The smoke

Every twentieth of a second of fire leaves a length of smoke in the air, from
where the muzzle was to where it is. Its width's square grows by `½ ε t³`, `ε`
being the air's turbulence. It goes once it is too thin to see.

## The impacts

A hit's sparks are tracers' streaks, short ones. Its dust and its water are
lengths of smoke, each thrown out with one end faster than the other so that it
stretches into a jet, and torn by noise. Dust is stopped by the air at its
height and hangs there; water goes up and falls back by its
own weight.

## The glare

Each light's glare is the eye's, as the
[flares'](../../../countermeasures/how-it-works/drawing-it/) is.
