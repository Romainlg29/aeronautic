---
title: Drawing it
description: "Puffs, met in closed form."
---

Each tire leaves puffs along its track, one every 0.4 m at `high`, and four times as
close for the short burst of smoke. Every puff of every tire is in one mesh, drawn in
one call.

A puff is a Gaussian blob. How much of it a ray meets is a formula, with no
marching, and it fades softly into the ground and the airframe rather than being
cut. Noise tears it, so it does not look like a ball.

Where a puff is follows from how it started and how old it is, so nothing is
stepped and the same landing looks the same at any frame rate. That is worked out
on the CPU, in doubles, and sent in the camera's own frame: a runway on a globe,
thousands of kilometres from the origin, is drawn as steadily as one at it.

A puff is lit by the sun, scattered once and dimmed by what of the puff it
crossed, by that light scattered again, and by the sky. Puffs do not shade each
other, nor the ground.

On the CPU, three tires throwing spray at 70 m/s cost under a millisecond a frame,
1,700 puffs drawn. With nothing in the air it costs next to nothing.
