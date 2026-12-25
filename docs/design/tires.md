# How `@aeronautic/tires` works

The reasons and the physics behind the code, moved out of its comments. Each section is named where the code points to it.

## Why a package of its own

The smoke is made by a wheel and a runway, not by an engine or a flare, so it fits none of the others' classes or settings.
Its puffs are thrown and slowed one by one, where contrails lays its along a path in the air: contrails' are read from the
trail they belong to. What they share, the quads, the closed form, the sort and the clock, is in core
([core.md](core.md), "Puffs and lines").

It follows how the object moves in the world, unlike the other effects, which fly on the flight's airspeed. A runway is fixed
to the ground: with any wind the airspeed is not the speed over it, and a puff laid by it would slide along the runway.

## The wheel, spun up by the runway, and the rubber that costs

The tread slides at s = V − ωr. The runway's drag μN turns the wheel at μNr / I, so s falls at the constant rate
a = μNr² / I. The work done sliding is ∫ μN s dt = μN V² / 2a = ½ (I / r²) V². It is the wheel's own energy at the end, and
does not depend on μ or N. The aircraft is taken not to slow meanwhile.

`slideTread` integrates a step exactly, ending where the slip does, so the total is the same at any frame rate. The frame
the tire touches in is shared between the air and the ground by its height.

Sources:

- The 747's wheel: 46.2 kg·m², tire radius 0.622 m, 295,743 kg on 16 tires, 75.6 m/s, spun up in about 0.1 s
  ([core.ac.uk/download/217157047](https://core.ac.uk/download/217157047.pdf)). Its sliding friction, 0.5, is our dry one.
- 16.7 g of rubber a tire at 80 m/s, and 0.2 for a wet runway's friction
  ([core.ac.uk/download/490851117](https://core.ac.uk/download/490851117.pdf)). Worked out there, not weighed. It quotes
  Morris (2006) for 45 g a landing in all, braking and turning included.
- Smoke from landing airliners was sampled by Bennett et al. (2011), who found particles of 10 and 50 µm and too few finer
  ones for their counters. It gives no mass or opacity to use here.

Estimates: the share of the rubber that is smoke (0.3), its extinction (4,400 m²/kg, the usual figure for
smouldering, not flaming, materials, attributed to Seader and Einhorn; we did not get to the original), its albedo (0.92)
and asymmetry (0.6), how much of the aircraft's speed it leaves with (0.3), and how long a wheel spins on in the air (30 s).

With them a fighter's main tire at 70 m/s wears 2 to 4 g and hides a few square metres. If a measured opacity turns up,
`SMOKE_SHARE` is the number to change.

## The speed over the ground, and one smoke a landing

The speed was first the metres of a frame over its seconds. An app whose physics steps at 60 Hz and draws at 144 then shows a
wheel that stops and starts: each start slipped anew, and six seconds of rolling made 623 m² of smoke where 3.3 were due. A
second's pause with the clock running did the same once. Two things stop it:

- The speed is core's `SteadyVelocity`, the slope of the last fifth of a second, and the heading is kept with it. What is laid
  a metre, the puffs and the water, goes by the metres really moved: those add up whatever the frames.
- A wheel that has kept up is `isSpunUp`, and turns with the runway until it leaves it. A tire first seen on the ground is so
  from the start.

## Hydroplaning

Horne's rule: V = 9 √p for a turning tire and 7.7 √p for one that is not, in knots and psi. The depth it needs is 0.1 to
0.4 inch by the tire and the runway (NASA TN D-2056); we take the least, for a worn tire on a smooth runway. The friction left, 0.02,
is an estimate. A turning wheel that spins down as it hydroplanes is not modelled.

## The water a tire throws up

NLR's CRspray (NLR-TP-2001-204) has the shape of it: the speed of the wave goes with the hydroplaning speed, its elevation falls from
40° at low speed to 20° at hydroplaning (Maltby and Slatter, 1969), and speeds and directions scatter about the mean. ESDU
83042, the standard method, is not open. So the 0.3 of the ground speed the water leaves with, the 0.4 of that along the runway, and the
5 % of it that is mist are estimates.

Drops: the largest that hold in an airstream have a Weber number of 12. The sheet's drops meet the air at the launch speed, the
mist at the aircraft's. Their fall speed is Schiller and Naumann's drag, which gives Gunn and Kinzer's measured raindrops
within 8 %. The length their drag stops them in is v² / g, with v that fall speed.

## How a puff moves and spreads once it has left the tire

**Smoke and mist** are carried by the air. A puff's momentum is shared with the air it takes in, so u σ³ is constant, and
its width grows with its path, dσ/dx = α. Then σ⁴ = σ₀⁴ + 4 α u₀ σ₀³ t. A thermal's radius grows by a quarter of its path (Morton,
Taylor and Turner, 1956), and σ is about half the radius: α = 0.125. The air's turbulence adds ½ ε t³ to σ², as in
countermeasures. A puff on the ground is a half Gaussian, whose mean height is 0.8 σ, so it rises as it widens.

As with contrails' puffs, half of a cloud's variance is where its eddies are and half how big they are.

**Drops** are not. Slowed by the square of their speed they go L ln(1 + u₀t / L), and fall L ln cosh(gt / v). Taking the two apart is
an approximation, good while one of the two speeds is small.

## The puffs, each a Gaussian blob met in closed form

Core's `gaussianPuff`: the ray's miss sets the depth, and the part of the ray in front of the scene and the camera is summed. One octave of noise, fixed to the puff and the world's axes, tears each one:
smooth puffs read as a row of balls, which is what we drew first.

Everything is worked out on the CPU, for each camera, and sent in its view space. In a shader it would need the world's positions as
floats, half a metre apart on a globe. Three tires spraying at 70 m/s took 0.8 ms a frame in Node, 1,655 puffs drawn out of 3,072 kept.
It has not been timed on a GPU.
