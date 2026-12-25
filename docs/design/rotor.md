# How `@aeronautic/rotor` works

The reasons and the physics behind the code, moved out of its comments. Each section is named where the code points to it.

## What the rotor's meshes are

Three meshes in one group at the hub. The blades are a surface, lit by the
scene's own lights, so they stay in the scene. The vortices and the dust are
volumes: they add what they scatter over what they let through, stop at the
scene's depth, and go in core's volume pass if there is one.

The first of the three drawn in a frame moves the clock, the flight and the
dust on, whichever it is: any of them can be off.

## The induced velocity

Momentum theory: v = √(T / 2ρA) in a hover, v² (v² + V²) = v_h⁴ flying along,
which has a closed root. The disc's angle to the airstream is left out of
Glauert's relation: it matters in a descent, where the relation fails anyway.

The thrust is held under C_T/σ = 0.15, a little past where blades stall, so a
rotor running down stops blowing without the app saying so.

## The wall jet

The exponents, u ∝ r^-1.143 and z ∝ r^1.028, and the ground's slowing of the
flow through the disc, 1 - 0.9 e^(-2H/R), are the ones of the FAA's rotorwash
model (<https://rosap.ntl.bts.gov/view/dot/12166>).
The copy read is a poor scan. Its text gives the decay exponent clearly, and the
growth exponent as "0.28". It is taken as 1.028: a radial wall jet grows
almost in proportion to its radius, as Glauert's solution has it.

The report's constants for the start of the jet were not legible. Here it
starts at √2 R from the axis, the width of the contracted wake, at the wake's
own speed, and as high as carries the thrust's momentum:

    T = 2π r ρ u² z ∫f² dη, so z = 0.235 R for f = sech²(0.88 η)

The thin layer that sticks to the ground, about 0.15 z, is left out: no puff is
that small.

The vertical flow follows from the horizontal, by continuity, so the jet draws
in as much air as it carries out. Under the disc that inflow is the rotor's own
column of air. The faster of the two is taken, not their sum.

The disc draws air in as a sink spread over its area, with its mirror image under
the ground so that none passes through it.

The friction velocity is a twentieth of the peak speed, a skin friction
coefficient of 0.005. It leaves out what the tips' vortices add as they strike.

## What it lifts

- The threshold is Shao and Lu's (2000), with A² = 0.0123 and γ = 2.9e-4 N/m,
  Kok and Renno's fit, both as in Kok et al.'s review
  (<https://arxiv.org/abs/1201.4353>).
- The flux along the ground is White's, 2.61 ρ/g u³ (1 - t)(1 + t)², t the
  threshold over the friction velocity.
- What goes up of it is Marticorena and Bergametti's 10^(13.4 c - 6) per
  centimetre, c the clay's share. Phillips and Brown used both for helicopters'
  brownout (<https://eprints.gla.ac.uk/5006/>).
- Spume starts at a 10 m wind of 7 to 11 m/s (Andreas, 1998). With his drag
  coefficient, 1.2e-3, 10 m/s is a friction velocity of 0.35 m/s.

Dust at 19 % clay, near the top of the measured range, lifts some 13 kg/s under
a UH-60 at 10 m. That fills the cloud to about a gram a cubic metre, thick enough
to hide the aircraft. At 10 % it lifts a sixteenth of that, a haze. How much of
snow and spray goes up is set by eye for the same reason, and said to be an
estimate.

## The puffs

On the CPU, so a cloud has a history: it stays behind when the rotor moves on,
and goes back down through the disc. A thousand puffs take well under a
millisecond of arithmetic, in typed arrays, with nothing allocated.

A raymarched density round the rotor was the other way. It has no memory, and it
marches every pixel the cloud covers, which close to the ground is all of them.

- Each is born where the ground gives most, by the rings' cumulative share.
- Its eddies are a Langevin walk: σ is 0.3 of the wall jet's speed there, and
  each eddy lasts the time it takes to turn over.
- It spreads at 0.18 of the eddies' speed. The big eddies carry a puff whole
  and only the small ones widen it. At 0.45 the median puff was 8 m wide in 15 s
  and the cloud a fog with no shape.
- They are drawn the farthest first, by a counting sort into 512 depths.

Each is a Gaussian ball, summed in closed form along the ray and clipped where
the scene is, by tanh in place of the error function. The argument is held to 5:
over a far plane it was large enough for tanh to be no number, and the dust
vanished against the sky. Two octaves of noise break it up.

## The light in the cloud

Each puff knows how much of the cloud the sun crosses to it, from a grid of 24 by
24 columns laid over the cloud each frame, thinning upward from its middle.
Three terms: the sun once, by Henyey and Greenstein; the sun many times over,
which for a deep cloud comes to what a white wall sends back, 1/π; and the light
from round it, half the sky's and half the ground's.

## The vortices' path and cloud

The path is Landgrebe's prescribed wake (USAAMRDL TR 71-24): the contraction
0.78 + 0.22 e^(-Λψ), Λ = 0.145 + 27 C_T, and the sinking in two slopes, before
and after the next blade. The twist enters in degrees, negative for washout. In
forward flight, which he did not measure, the slopes fall as the induced velocity
does and the airstream carries the whole aft. It is worked out in the vertex
stage, so a turning rotor uploads nothing.

The core is 0.05 chords at birth and spreads by Squire's law, with a₁ = 2e-4, the
top of Bhagwat and Leishman's range. Its pressure is Vatistas' (n = 2) in closed
form. The air's expansion is a moist adiabat, solved by halving, summed over the
core to an extinction a metre and a width. 24 ages are worked out, and only when
the circulation, the speed or the day changes.

## The blades

`bladeCoverage` in `bladeBlur.ts` is the same formula as `bladeMaterial.ts`, for
the tests, which check it against a slow sum over the exposure.

A shutter that closes at the frame's time, swept back from there: the blades and
the vortices' starts are where the shutter closed.
