---
title: The shutter
description: "Why the blades streak rather than strobe."
---

A blade turning four times a second and drawn once a frame is a frozen blade in
another place each time: it strobes. A camera's shutter is open for a while, and
each point of the picture is dark for the share of it that a blade was in front.

That share has a closed form. Round a circle of the disc the blades are a square
wave: one over a blade, zero between. The share is the wave's mean over the angle
the rotor turned while the shutter was open, the difference of its integral at
the two ends. It is exact for a still rotor, for a streak and for a hundred
turns, and costs two evaluations a pixel.

A sweep shorter than a pixel is taken as a pixel's, which keeps the edges of a
still blade smooth.

The film's own wagon wheel is kept: where the blades pass near the frame rate the
streaks seem to turn slowly, or backwards, as they do on film.
