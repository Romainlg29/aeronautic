---
title: The blades
description: "What a propeller and a helicopter's rotor sound like, and by which formulas."
---

A blade pushes on the air. A point of the air near it feels the push come and go as
each blade passes, and that is the beat: a tone at the blades times the turns a
second, and its harmonics.

## A propeller

A propeller's thrust and torque are steady, so all it sends out comes from the push
going round. Gutin worked that out, and
[Garrick and Watkins](https://ntrs.nasa.gov/citations/19930092212) put it in flight.
Each harmonic comes from the thrust, the torque, the angle off the axis and how fast
the tips go. The tips' speed counts most: each harmonic falls away far faster than the
last as they slow. So a propeller at full speed buzzes, and at idle it hums.

## A helicopter's rotor

A helicopter's blades meet the air of the last one, and more of it on one side than on
the other, so their push changes all the way round. That sends out far more than the
steady push does, above all in the high harmonics. Lowson and Ollerhead worked it out
as charts, which
[NASA TM 80200](https://ntrs.nasa.gov/citations/19800007615) gives. They are read here
by the tips' speed, the thrust and the angle off the disc.

Against the four harmonics that report measured, the levels are within 3.5 dB.

## The rush

Under the beat is a broad noise, the air shed off the blades, strongest along the axis
and weakest in the disc. Its level and its spectrum are Schlegel's, from the same
report. It was made for helicopters: for a propeller it is an estimate.

## How it is played

A sine for each of the first 24 harmonics, all started at one instant and all bent
by one node, so that they stay in step as the pitch changes and add up to a pulse a
blade. How their phases really lie is not in the charts: that they pulse together is
a choice. Harmonics under 20 Hz, which nobody hears as a tone, fade out, and are not
counted in `soundPressureDecibels`.

The rush is one loop of noise. The delay, the pitch's shift and the air are
[the engines'](../the-air/).

## What is left out

- The engine: a piston engine's exhaust and a turbine's whine.
- Blade slap, the crack of a blade cutting the vortex the last one left, in a descent
  or a hard turn.
- The noise of the blades' thickness, and of the shocks on tips near the speed of
  sound.
- The swish: the rush here is even, where a real one comes and goes with the blades.
