---
title: The noise
description: "How it is made in Web Audio, and what it costs."
---

The levels and pitches need something to play. Each kind of noise is a loop of 5.5
seconds, made once a page when the first engine starts, from its own spectrum:

- **The large eddies'** and **the fine ones'**, the two shapes Tam, Golebiowski and
  Seiner found every jet's noise to be made of
  ([1996](https://ntrs.nasa.gov/citations/19970011091)): a peaked one, heard aft, and
  a broad one, heard abeam.
- **The crackle's**: the large eddies' noise with its pressure skewed and its waves
  steepened until the strong ones overtake the weak ones, which is what the air does
  to them.
- **The shocks'** and **the fan's hiss**, by their own spectra.

The noise is random, but the same on every page load.

Each engine plays the loops from its own place in them, at the speed that puts their
peak where the formulas have it. The whine and the buzz-saw are oscillators. No two
engines turn at quite the same speed, so a twin's fans beat against each other.

## What it costs

The formulas take a few hundredths of a millisecond a frame. The browser mixes the
sound on its own thread: seven sources and two filters an engine. The loops take about 60 ms each to
make, one a frame, in the first few frames.

When the volume, the throttle or the distance changes, each level glides to its new
value over a frame or two, so there are no clicks.
