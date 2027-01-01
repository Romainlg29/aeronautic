---
title: The sonic boom
description: "When the shock arrives, how strong it is, and how it is played."
---

## When it comes

An aircraft that closes in on you faster than sound catches up with its own sound.
What it made over a stretch of its path then arrives at once: that is the shock. It
left where the aircraft was closing at exactly the speed of sound.

The same path that says [how late the engines are heard](../the-air/) is searched for
that moment every frame. So a turn, a dive or an acceleration through Mach one sends
its boom where it should, and may send more than one.

## How strong it is

An aircraft pushes the air aside as its cross-section changes, and its wings push the
air down. Whitham's theory adds both up along it into one pressure wave. On its way
stronger air runs ahead of weaker, so the wave steepens into shocks, and shocks that
catch up with each other become one.

Far off, any aircraft's pressure wave ends as an N: up at once, evenly down as far
below the air's pressure, and back up at once. NASA's simplified method
([Carlson, 1978](https://ntrs.nasa.gov/citations/19780012135)) rests on the same
theory.

- It weakens as the distance to the power three quarters, faster than plain sound, as
  the shocks eat into the wave.
- It grows longer as the distance to the power one quarter.
- Near the aircraft it is as long as the aircraft itself.
- From thin air to thick, it goes as the root of the two pressures.

Against
[NASA's measurements](https://www.nasa.gov/centers/dryden/pdf/120274main_FS-016-DFRC.pdf)
on the ground, which doubles the pressure:

| aircraft                 | measured | here  |
| ------------------------ | -------- | ----- |
| SR-71, Mach 3, 24 km     | 43 Pa    | 37 Pa |
| Concorde, Mach 2, 16 km  | 93 Pa    | 75 Pa |
| F-104, Mach 1.93, 15 km  | 38 Pa    | 40 Pa |
| Shuttle, Mach 1.5, 18 km | 60 Pa    | 76 Pa |

## From the aircraft's shape

Without a shape, the cross-section swells and shrinks as a parabola's and the lift
grows evenly. A captured aircraft has the real ones: cut along the Mach cone, at four
Mach numbers and for five directions round it, so it isn't the same below as beside.

The docs' fighter at Mach 1.5 and 3 km is 190 Pa, where the default light fighter is
129 Pa: it is twice as large across.

## How it is played

The wave is written out as samples and played once, from where the shock left the
aircraft. A shock takes 2 to 3 milliseconds to rise at 30 to 100 Pa, and less when
stronger, so a near one cracks and a far one thumps.

A fighter's two shocks are about a tenth of a second apart ten kilometres off, and
sound as a quick double bang. Most of what is between them is too low to hear, and too low
for small speakers.

It plays by the same `fullScaleDecibels` and `adaptation` as the engines, its peak
where the peaks of a noise as high would be.

## What is left out

The ground's reflection, the rumble turbulence adds, the focus of a turn or an
acceleration, and the exhaust's own effect on the tail's shock. Within some 100 m the
theory no longer holds well and a captured shape comes out too loud.
