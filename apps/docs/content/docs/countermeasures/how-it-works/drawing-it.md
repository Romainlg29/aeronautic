---
title: Drawing it
description: "Glare, light, and what runs where."
---

Everything about each flare is worked out on the CPU, a few dozen a frame:
its grain, its intensity, where it is. The GPU only spreads that over the
screen as glare, one quad a flare.

Each flame is drawn as [the lights'](../../../lights/how-it-works/glare/)
are, with the same code from `@aeronautic/core`: its illuminance at the eye,
through the haze, times CIE 146's glare spread function for the observer.
What the eye does not scatter stays in the flame's own disc, its true size
or a pixel. The glare reaches as far as the eye's scatter carries that much
light over what the screen shows.

The brightest flares also light the scene: three's point lights, at their
intensity in candela times the exposure, their colour the flame's. How many
is the quality's.

The flame the airstream draws off the grain is one quad a flare, turned to the
eye: a line of soft balls of light, each dimmer than the last, summed in closed
form. It is soft at its sides and its tip, a ball from right behind, and gives the
same light from every side. Its length flickers with the flare's age, so a
replay looks the same.

Each flare's smoke is drawn as the eddies it is made of, in the same puffs as
[a missile's smoke](../../../contrails/how-it-works/missile-smoke/): Gaussian
balls scattered about the flare's path, up to 384 a flare at `high`. The flare
leaves a point about ten times a second, with so many puffs to the next, and a
puff stays where it was left in the air. The CPU lays them along the path with
the flares' light on each; the GPU scatters them, lights them by the sun and
the sky through the trail's own shadow, and shows 1 − e^-τ of it.

In a WebXR headset the glare, the smoke, the trails and the chaff are drawn for
both eyes. The headset's frame cannot be read while it is drawn, so there the
smoke is cut where it meets a surface instead of fading into it.

Each chaff cloud is one quad facing the camera, three σ each way of its
two axes as they show from where the camera is: its length along its
path, foreshortened, and its width. The CPU gives its corners the light it
scatters and its depth through its middle; the GPU spreads that as a
Gaussian across both axes and shows 1 − e^-τ of it. The sun's and the
flares' share comes by glints: each pixel draws a Poisson count of them for
the mean its depth and the CPU's count per unit of depth give, from a hash
of the pixel, the cloud and the step of the clock.

The lights, the glare, the trails, the smoke and the chaff are all drawn from the
first frame, before any flare leaves: a light added or a material first
drawn has three build its pipeline, and that stalls the frame for a second.

## Left out

- **The flame's shape at the grain**: it is drawn as a disc of its area.
- **A lens's flare**: the glare is the eye's, with no spikes or ghosts.
