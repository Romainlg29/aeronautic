---
title: Drawing it
description: "Soft puffs, one noise, and what runs where."
---

There is no physics to explain here: every number was chosen by eye. This is
how it is drawn.

## A puff

Fire and smoke are the same thing at different heats: a soft ball, or a long
one with round ends, drawn as a rectangle facing the camera. Each pixel works
out where it is on the ball's front, and reads a small tiling volume of
billows there, round tops with creases between them. The billows do four
things:

- **They break the edge up**, more and more as the puff wears away.
- **They shade it**: a second reading a little towards the sun tells which
  side of each billow is lit.
- **They cool it unevenly.** The tops go to soot first, the creases glow last.
- **They darken the creases** from the sky's light.

A puff fades where it meets the scene and as the camera flies into it, so
neither cuts a line through it.

## An explosion

It is worked out from its age and its seed alone, so nothing is simulated or
kept: the same seed at the same age is the same picture. The fireball's balls
are thrown out fast and stopped at once, then climb and swell as they cool.
Burning pieces fly on arcs, their smoke laid along the way they came.

## A trail

A hit leaves a puff at even times, kept where it left in the air. Each is drawn
from there to the one after, so at speed they stretch into one trail with no
gaps, curving as the aircraft turns. The flames are tongues that run from the
hole to their tip, one after another.

## What it costs

Each effect is one draw: its puffs are laid on the CPU for the camera, sorted
furthest first, and sent as instances. What costs is the pixels, each puff in
front of another shading them again: fewer puffs, or half the resolution,
is what makes it faster.

The point lights are there from the start, dark: three compiles every
material again when a light is added.
