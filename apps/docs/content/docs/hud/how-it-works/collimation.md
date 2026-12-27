---
title: Collimation
description: "Why the symbols lie on the world."
---

A HUD's optics send each point of its picture out as a parallel beam. The eye
finds it at infinity, in one direction, wherever the head is. So a line drawn
towards the horizon is on the horizon.

## Drawing it

Each symbol is strokes between directions, not between points on the glass. For
each stroke's corner, the shader takes the ray that way from the camera and finds
where it meets the glass. The stroke is drawn there. From another place it lands
elsewhere on the glass, and still in the same direction.

What falls outside the glass is dropped, and what the scene hides from the glass
is hidden. From past the glass nothing is drawn, as the light goes to the pilot.

The camera's place is worked out from the pilot's eye in double precision, so
the symbols hold still far from the world's origin.

## The strokes

A cathode ray tube writes a HUD's symbols with its beam: a round, Gaussian spot
moved at an even speed. A stroke's light is that spot's, summed along it, so two
strokes that meet end to end show no joint. It is 1 mrad wide where half as
bright as its middle, the width such HUDs are specified to.

## What it leaves out

- The reflections, ghosts and tint of a real combiner, which passes some 80 % of
  the light.
- A small parallax, under a few milliradians in a real one.
- Two eyes: in a headset, the strokes are placed for one camera.
