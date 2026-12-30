# How `@aeronautic/engine-sound` works

The reasons and the physics behind the code, moved out of its comments, and what was tried.

## Made, not recorded

A recording has one engine, one throttle and one place it was heard from, with the delay, the shift and the echoes of the day
in it. It would also have to be licensed, shipped and loaded, when the libraries make no request. Noise can be made: a jet's is
a random signal of a known spectrum and level, so it only takes a formula for each.

## The sources

- Stone and Montegani (NASA TM-81470, 1980, NTRS 19800013561): the level, direction and pitch
  of the mixing and shock noise of a jet.
- Tam, Golebiowski and Seiner (1996, NTRS 19970011091): the two similarity spectra, F and G.
- Heidmann (NASA TM X-71763, 1975, NTRS 19750017876): the fan's hiss, tones and combination tones. Its direction tables and the
  buzz-saw's lines are read off its figures.
- NASA SP-8072 (1971): a rocket turns about half a percent of its power into sound.
- ISO 9613-1: the air's absorption.
- Brigham Young University's measurements of the F-22 and the F-35 on tie-down: directions and skewness.

## The engine

`exhaust.ts` goes from the throttle to the jet. The params say the engine at full power, standing at sea level, with the
afterburner's names, so one set can go to both packages. The fan's pressure rise goes from a share at idle to all of it, its
speed as the root of the work, and the jet expands to the pressure outside. Checked at full power: the airliner comes to 124 kN
and 406 kg/s; the fighter's jet to 978 m/s dry and 1275 m/s in reheat.

An engine turned off is recorded in the path as a throttle under zero, so that it, too, is heard late.

## The roar and its limit

The level square to the jet is Stone's,

OASPL = 141 + 10 log A + 10 ω log(ρj/ρa) + 75 log(Ve/c), less the air's density and speed of sound,

with Ve = V (1 - V₀/V)^(2/3) for the aircraft's speed, and the convection factor's -15 log aft. It was fitted to jets slower than
a fighter's. Taken as it is, it makes 0.9 % of the fighter's jet in reheat into sound, and 2 % of the rocket's, over the half a percent
measured on rockets. So the level is joined to the one of 0.5 %, as two resistances in parallel, which leaves 0.25 % and 0.33 %. The limit is on power, and the formula is a level
in one direction: they are joined through the convection factor's mean over the sphere. Without that mean the rocket radiated far
too little.

The peak is at a Strouhal number of one abeam, a decade lower astern. `θ' = θ (V/c)^0.1` moves a faster jet's pattern, and past
110° refraction takes 0.05 dB a degree.

The large eddies' share of the power goes from none at 100° to all at 140°, which is how Tam's two spectra trade places.

## The shocks

Stone's level is 162 + 10 log(β⁴ / (1 + β⁴)), β² = Mj² - 1, for a convergent nozzle. A fighter's nozzle is convergent-divergent,
built for a Mach number of its own, so the strength here is (Mj² - Me²)²: none when the jet leaves at the air's pressure.

## The crackle

Loud jets are lopsided: BYU measured a skewness of 0.25 to 0.4 at military power and 0.35 to 0.5 in reheat, on the F-22 and the
F-35. The loop is made from the large eddies' noise. An exponential gives it a skewness of 0.46. Each sample then lands early by
its own pressure, as in Burgers' equation, and where a strong one overtakes a weak one the strong one is kept: weak-shock theory.
The result has the steep fronts that are heard as tearing. It is traded for the smooth loop, at the same power, between a
convective Mach number of 1.3 and 3.

## The delay

Web Audio's `DelayNode` could delay the sound itself, and its change of length gives the Doppler shift for nothing. It was not
used: it takes up to 34 s of samples for each engine, and a camera's cut becomes a screech. Here the _parameters_ are delayed. The
path of the last 2048 frames, 34 s at sixty a second and so 11 km, is searched for the latest moment whose sound has had time to
arrive. The engine is worked out for that moment, and the shift is put on the loops' speed. Noise has no memory, so nobody can
tell it from the noise that left then.

The path is kept in the frame of still air, because sound runs through that and not through the scene. The aircraft's velocity
through it is integrated into a position, and the listener's place in it follows from where the two are in the scene. That one
rule covers an aircraft that crosses the scene and one held still with the air going by. With an airspeed of zero the aircraft's
own movement is differentiated instead.

Both speeds read off positions, the listener's always and the aircraft's without an airspeed, are core's `SteadyVelocity`: the
metres of one frame over its seconds are nothing, then too much, when the app's physics steps apart from the frames, and the
pitch jumped with them, from 1 to 4 where 1.6 to 2.3 was due. What is left of the steps is a few per cent, which near the speed
of sound is still a warble, so they are eased over a tenth of a second too. An aircraft's first fifth of a second can't tell
how fast it flies, so its path starts again until then.

Past the end of the path, the oldest moment is carried back in a straight line, so an aircraft is heard from its first frame.

Ahead of the Mach cone no moment fits: silence. Behind it two do, and the later is taken. The earlier, heard backwards, is
fainter.

The air between the two is taken as the aircraft's: its speed of sound and its absorption, whatever the listener's height.

## Blades

**A propeller** is Gutin's ring of steady forces at 0.8 of the radius, in flight by Garrick and Watkins (NACA TN 3018, 1953, NTRS
19930092212). The harmonic m of B blades has a pressure of m B Ω / (2π c s) |T cos θ / s - P c / (Ω² r²)| J_mB(m B M sin θ / s), s being
1 - M₀ cos θ, over the root of two. The unit test adds up the dipoles round the ring on its own and gets the same.

**A rotor** by the same formula is far too quiet past its first harmonics, whose loads change round the turn. Lowson and
Ollerhead's charts have that, digitised from NASA TM 80200 (1980, NTRS 19800007615) at Mach 0.5, 0.6, 0.7 and 0.9, five
angles and four harmonics, and read between them. The report's measured harmonics are 85, 79.5, 76 and 73 dB, met within
3.5 dB. The Mach number is the one of the advancing blade at 0.9 of the radius, over 1 - M₀ cos θ. Under Mach 0.5 the level goes as
the sixth power of the speed, an estimate.

**The rush** is Schlegel's, by the same report's equation 8. For its example it gives 84.5 dB at 289 Hz, as the report does. It is a
helicopter's formula, used for propellers for want of one of their own.

**One `EngineSound`.** Blades were to be a class of their own. As parts, they share the path, the output and the level under
full scale, and an aircraft may have jets and blades. What is common to an engine and to blades is `MountedSource`; the
speed, the thrust and the power are kept beside the path's samples, as the throttle is, to be heard late.

**The harmonics in step.** 24 oscillators, each with its gain. Told their pitches one by one they would drift out of step. They keep
their own frequencies instead, and one constant source, in cents, bends them all through `detune`. They start at one
time given ahead, 50 ms, since a start without one may land in two blocks. That they start as sines, and so add up to a sharp
pulse, is an estimate: the charts have no phases.

**Under 20 Hz** a harmonic is taken down as a fourth-power filter would. A UH-60's first is at 17 Hz and is its strongest. Left in, it
set the level all of it plays at, and moved the speakers for nothing.

Left out: the thickness and the compressibility of the blades, blade slap, the rush's swish with the blades, and the
engine that turns them.

## The wind on the airframe

**The wing, the flaps and the gear** are Fink's method as ANOPP has it (Zorumski, NASA TM-83199 part 2, section 8.8, 1982, NTRS
19820012073; the same constants are in Burley, AIAA 2007-3459, NTRS 20070021696). For each part, a metre away,

p² = (ρc²)² P D F(S) / (4π (1 - M cos θ)⁴), with the span taken out of ANOPP's `Π b²`.

| part          | P                          | D                               | S at the peak, and here |
| ------------- | -------------------------- | ------------------------------- | ----------------------- |
| wing, tail    | 4.464e-5 M⁵ 0.37 A Re^-0.2 | 4 cos²φ cos²(θ/2)               | 0.1 fδ/U; 0.098         |
| fins          | the same                   | the same, from the side         | the same                |
| flaps         | 2.787e-4 M⁶ A sin²δ        | 3 (sinδ cosθ + cosδ sinθ cosφ)² | 2 fc/U; 3.3             |
| 1 or 2 wheels | 4.349e-4 M⁶ n d²           | 1.5 sin²θ                       | 3.16 fd/U; 3.34         |
| more wheels   | 3.414e-4 M⁶ n d²           | 1.5 sin²θ                       | 2.83 fd/U; 3            |
| leg           | 2.753e-4 M⁶ d l            | 3 sin²θ sin²φ                   | 1.33 fd/U; 1.17         |

θ is from the way it flies and φ from straight down. The directions are written with the cosines to the aircraft's axes, which
needs no angle and no arc: `2 y² / (1 - cos θ)` for the wing. A surface that leans shares its strength between lying and upright
by cos² and sin², an estimate. The convection is held off its pole by `(1 - M cos θ)² + 0.04 M²`, and M stops at one in the
powers: no measurement goes past it. `isClean` is ANOPP's other constant for a wing, 7.075e-6, a sailplane's.

**An opening** is CR-2714 (Bliss and Hayden, 1976, NTRS 19760021873). Its rear edge in the shear layer radiates 13.3 + 10 log(δ W
U⁶) dB, δ being 0.2 of the length: P = 6.9e-4 M⁶ 0.2 L W, peaking near U/L, with a lying edge's direction. Its howl is the report's
equation 7 less 12 dB, the mean of its measurements under that formula: P = 2.15e-5 M⁴ W², the same all round. The modes are at
U/L (m - 1/4) / (M / √(1 + 0.2 M²) + 1/0.57), the constants of Block (TN D-8351, NTRS 19770007874). That makes them the harmonics 3,
7, 11 and 15 of one tone, so one oscillator has them all. How they share the power, 1, 1, 0.5 and 0.25, is an estimate. It fades out from 8 to
14 times as long as deep, and a gear's well has none: the report says clutter breaks it up.

**No new loop.** At the pitches in the table's last column the jet's two loops follow the formulas' spectra: over third octaves the
root mean square and the worst are 1.0 and 1.6 dB for the edge, 1.1 and 2.2 for the wheels, 1.5 and 3.5 for the flaps, 1.1 and 2.1
for a leg, 1.4 and 2.4 for an opening. A loop of their own would each take 45 to 80 ms to make and a megabyte to keep. Each starts
at a place of its own in the loop, or two parts would add up as one.

**One source for the airframe.** Its parts are some metres apart, and it is heard from tens or hundreds: a source each would be a
panner and two filters each. Parts of a kind that come together are added up as they are mounted, at their mean pitch by strength.

**Under 20 Hz** a noise is taken down by its square, as it reaches over its peak, and the howl by its fourth power, at its second
mode.

**What it costs.** In Node, a frame of the fighter's two engines took 22 µs, 25 with its wing alone and 25 to 27 with everything out. A part that
is under a hundred thousandth of full scale is stopped and taken out of the graph, and one starts at twice that, or it would
flicker. The filters' and the panner's parameters are read once a block for every voice, engines' too: it took 13 to 15 % off the
audio thread's time for two engines. Against reading them each sample, the worst 50 ms of a pass at 200 m/s, 45 m off, moved by 0.2 dB, and
the difference is 32 dB under the sound.

**Checked** with the fighter at idle going by at 120 m/s, 56 m off: 88.9 dB at most when clean, 97.2 with its gear down and 95.2
with its bay open.

**Left out:** slats and leading-edge flaps, as a model doesn't say whether they are slotted, which is what makes them loud; spoilers,
air brakes and stores; the airframe's shadow, so the gear is as loud from above; depth modes, tones of wells and of gaps.

## The sonic boom

**When.** For a sound left at time s, `spare(s) = c (t - s) - r(s)` is how much further it has run than it had to. It is what the
delay is searched with. Its slope is the closing speed less c, so where an aircraft closing faster than sound falls through
c, `spare` has a peak: that is the shock's ray, and it arrives when the peak goes through zero. Each frame looks for a peak
that was under zero for the last frame's ears and is not for this one's. One rule covers a straight pass, a turn and an
acceleration, and needs no angle or cone. Before the oldest sample the peak has a closed form. A peak can move to the sample
beside it and come through again, so two within a quarter of a second are one.

**Whom.** Ears that go within c/2 of the aircraft's velocity fly along with it: they would meet the standing shock, not an N,
and orbiting a held aircraft would bang at each turn. A cut is not heard either.

**How strong.** Whitham's theory, with β² = M² - 1, r the distance to the line flown, and A the areas cut along the Mach cone,
the volume's plus the lift's, `β L / (γ p M²)`:

F(y) = 1/2π ∫ A''(ξ) / √(y - ξ) dξ, Δp = p γ M² F / √(2 β r), heard at y - k √r F, with k = (γ + 1) M⁴ / (√2 β^1.5).

p is the root of the pressures at the aircraft and at the ears, Carlson's (NASA TP-1122, 1978, NTRS 19780012135), whose lift
parameter is the same `β L / (γ p M² l²)`.

_F added up, not F._ `S = ∫F` needs only A', which is exact for areas in straight lines between places. F is its slope
across two half places.

_The shocks._ The curve `y - k √r F` folds over itself. Rather than balance areas shock by shock, each point carries its
potential, `S - k √r F² / 2`, and where folds overlap the highest one is heard (Hopf and Lax). Ahead of the first sound it is zero.
Any number of shocks, merged or not, comes out of one pass, and no fold that runs back is ever the highest, so those are skipped. Two traps:
between two points the potential is a parabola and not a line, or false shocks show up everywhere; and S has to be added up
again from the F that is used, or the two disagree. Far off it goes to the closed form of the N wave, which was used before
(`sonicBoom.test.ts`).

_The shape._ Without one, a parabolic body's, 16 S x² (1 - x)², and a lift growing as 3x² - 2x³. With one, `flight-capture`'s
cuts, in a straight line between Mach numbers and directions. The fighter and the default light fighter, in Pa under them, both
at 18 t:

| Mach, distance | default | fighter's shape |
| -------------- | ------- | --------------- |
| 1.2, 30 m      | 2908    | 5875            |
| 1.2, 100 m     | 1409    | 2597            |
| 1.5, 500 m     | 531     | 837             |
| 1.5, 3 km      | 129     | 190             |
| 1.5, 9 km      | 41      | 55              |

The fighter is 5.0 m² across and the default 2.5, and far off the strength goes about as the root of that. At Mach 1.2 it has seven
shocks at 30 m, four at 300 m and two at 3 km. NASA's fact sheet FS-016 has up to 144 lb/ft² for flights under 100 feet: an F-4's size at 29 m
and Mach 1.26 comes to 157 here with the default shape, doubled by the ground. A captured shape is about twice as strong as that at 30 m, as
the theory takes the aircraft as a line, which it is not from two lengths off. It is not capped. The high cases are in
`sonicBoom.test.ts`, all within 30 %. Cross-sections are estimates, and were not tuned one by one.

Under Mach 1.05 the strength is that of 1.05: T has no limit at Mach one.

**Where it can't get.** By Snell's law the ray turns back up where `c(z) cos(elevation)` reaches the aircraft's c. That is one line,
with the standard atmosphere at the listener's height, and gives both the cutoff Mach number, 1.15 from 11 km, and the edge of
the carpet. The delay itself still takes the aircraft's c all the way.

**The wave.** The shocks' rise is 0.15 Pa·s over their strength: 2 to 3 ms were measured at 30 to 100 Pa (NTRS 19940028990).
It is written out for each boom, averaged twice
over the rise, at 16 samples a rise and no finer: a far boom's buffer is 8 kHz, which the browser fills in. The peak is known, unlike a noise's, so it plays where
the peaks of a noise as high would, 18 dB over its mean. A boom is not started in a suspended context: they would all wait
for the click, and play at once.

**Its cost.** Nothing until the frame it is heard in, then once: 0.06 ms for the wave's shape and 0.1 to 0.2 for its samples in
Node, once compiled. The first ever takes some 9 ms, as code that never ran does, and would drop a frame just as the boom is
heard. So one is worked out as the first boom is mounted. After it the next takes 1 to 2 ms.

## The air's absorption

Absorption grows about as the square of the pitch. Two low-pass filters in a row, each with a Q of a half (-6.02 dB, as Web Audio
reads it), take 6 dB at the pitch where the air takes 6 dB over the distance. At 10 °C and 70 % the
formula gives 1.04, 3.66, 33.1 and 118.5 dB a kilometre at 250 Hz, 1, 4 and 8 kHz.

## How loud it plays

From an idling engine a kilometre off to reheat at 25 m is about 90 dB. `adaptation` takes out half by default. Every part of
every engine of an aircraft moves by the same number of decibels, worked out from their sum, so their balance stays right. The
noise's peaks stand well over its mean, the crackle's most: 18 dB of headroom keeps the loudest scene tried, two engines in reheat
at 25 m, at a peak of 0.81. At 14 it clipped.

## The voice

Seven parts an engine: five loops and two oscillators. The loops are 2^18 samples, made by an inverse transform of the spectrum
with random phases, so they meet end to end without a click. They are made once an audio context and shared: engines start at
different places in them, or a twin's two would add up as one.

All made at once they held a frame for 250 ms. They are made one a frame, the first engine's first, at 45 to 80 ms.

Two engines whose tones are the same to the last digit comb: some places are silent. Each engine is trimmed by 0.4 % of the last,
so they beat, as a twin's fans do.

The panner is equal-power, which puts a source at the side in one ear alone. The nearer ear's share is held to 0.8, and 0.35 goes
to both.

The gain is told, each frame, to fall to nothing 0.4 s later, and the next frame puts it off. So a hidden tab, which draws no
frame, falls silent.

## What was checked, and how

The scenes were rendered through an `OfflineAudioContext` in Chromium, and their levels, peaks and spectra looked at: a throttle
sweep, ahead and abeam, a pass at Mach 0.6, an airliner, and a pass at Mach 1.5, silent and then 121 dB.

The boom, the same way: a fighter in reheat 85 m off at Mach 1.2 gives 1196 Pa and peaks at 0.94 with the roar behind it, and
one at 9 km and Mach 1.5, 38 Pa, peaks at 0.13, over engines at 0.02. An `OfflineAudioContext` says it is suspended while its
callbacks run, so a boom is dropped there unless its `state` is overridden. The search and all the rest of a frame took 0.09 ms.

Blades, the same way, at a `fullScaleDecibels` of 120: a UH-60 hovering 10 m over and 30 m off is 105 dB and peaks at 0.20; going by at 70 m/s,
50 m up, 78 dB at first and 104 at most. At the rotor's edge, at 110, it peaks at 0.51. A light aircraft's propeller 10 m abeam is 106 dB. A
frame of the two rotors took 0.1 ms.

## What is left out

- Reflections: the ground doubles the pressure, the boom's too, and combs it. The place to add it is a second source under the ground.
- The core's compressor and turbine tones, higher and fainter than the fan's.
- Vectored nozzles: the jet is taken down the aircraft's axis.
- Air that changes between the aircraft and the listener: wind, layers, and the loudness of thin air heard from thick.
