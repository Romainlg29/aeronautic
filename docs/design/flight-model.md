# How `@aeronautic/flight-model` works

The reasons and the physics behind the code, moved out of its comments. Each section is named where the code points to it.

## Many aircraft, stepped together, off any clock of their own

Time comes in frames of any length and goes out in whole steps, so the
flight is the same at 30 frames a second as at 144. What is left of a frame
is made up by drawing between the last two steps

## The aircraft from the page: told what to do, flown on, and read

Without a worker `update` flies them there and then. With one it sends the
frame off and shows the last one back, so what is drawn is a frame behind,
and the page's thread does nothing but copy a few numbers

## A lifting surface's lift and drag at every Mach number, as tables

Slower than sound it is core's, which the vapour is drawn from too: DATCOM's lift slope and
Polhamus's suction analogy, so the vapour and the flight agree. Past Mach
1.2 it is linear supersonic theory. While the leading edge is swept behind
its Mach line the flow still knows it is coming, and the slope is the
slender delta's 2π cot Λ / E, Stewart's (1946); past that the edge is
supersonic, the slope is Ackeret's 4/β, and there is no suction left to
recover or to roll into a vortex. Between Mach 0.9 and 1.2 neither theory
holds, and the tables go smoothly from one to the other

## From a model and its engines to an aircraft that can be flown

The shape is measured: the wing station by station, a tailplane or a canard,
the fins, the body and where the control surfaces are. What cannot be seen
is given: the mass, where it is centred, and the engines. The rest is
estimated from those two, and can be given instead

## What the page and the worker say to each other

One message a frame each way at most. The numbers are in two buffers, the
controls and the output. Where the page is cross-origin isolated they are
shared, and only the message goes across; elsewhere they are handed over,
not copied, and handed back with the answer. Either way the page never
touches them while the worker has them: it asks for the next frame only
once the last is back

## The friendly API

`<FlightModel>` is a group that flies: put the model and its effects in it.
It is moved first thing in the frame and writes the nearest flight, so
everything that reads one follows

## What an engine pushes with, from what comes out of it

The settings are the plume's: the exit's size, Mach number, pressure and
temperature, and the gas. Momentum does the rest. A nozzle passes
ṁ = p A V / (R T) and, expanded to the air's pressure, pushes with ṁ V, so
whatever changes the exhaust changes the thrust: a rocket's mixture moves its
temperature, and with the same mass pumped through, its thrust as √T

A rocket's flow is its chamber's, so its thrust is ṁ V plus the exit's
pressure over the air's, and climbs as the air thins

A jet's flow is what its inlet swallows. At the same corrected speed that
goes as δ₀/√θ₀, the inlet's total pressure and temperature over sea level's;
past θ₀ = 1 the turbine is as hot as it may be, so the fan slows and squeezes
less. Reheat is the same flow, made hotter: the nozzle opens to pass it,
which is why it is not the exit as drawn that sets the dry thrust. And the
air came in at the aircraft's speed, whose momentum comes off: ram drag

## A propeller

The blades are `src/blades`' `propellerLoads`, whose sources and checks are in
[propellers-and-rotors.md](propellers-and-rotors.md). A step cannot afford them, so they are a table made with the aircraft: the
pull and the torque by the blades' pitch, the angle the air comes in at three quarters of the radius, and the tips' Mach number,
each over ρ V² R². That angle, not V/nD, so that a stopped propeller in the wind is in the table too. It takes about 100 ms a
propeller to make.

The engine is a piston one: a torque that the throttle scales, less what the thinner air takes by Gagg and Ferrar's
(σ - 0.117)/0.883. Idling it still gives 0.08 of it, and dead it drags with 0.06: both are estimates. The governor moves the pitch
in proportion to how fast the propeller turns over its rated speed, a radian a second for each whole one, at most 0.25. The
blades' inertia is that of aluminium ones a tenth as thick as they are wide.

All of an aircraft's propellers turn at one share of their speeds, with one pitch: there are two numbers in its state, however
many it has.

What pushes the body: the pull at the hub, the engine's torque the other way about it, and the gyroscope's push as the
aircraft turns. The wash over the wing and the tail, the pull to one side at an angle of attack, and the blades' own side force
are left out. The first would need to know which stations of the wing it goes over.

## A helicopter

`createHelicopter` measures nothing: a helicopter's body lifts little, and the model's own blades would be taken for wings. The
moments of inertia are from a UH-60's radii of gyration.

**The disc.** `src/blades`' `rotorLoads` run in the step, twice. The disc's tilt from the shaft is two numbers in the state. It goes to
where the stick and the wind have it with a lag of 16/(γΩ), and stays behind as the body turns, which is what damps a
helicopter. The lift goes along the disc's axis, and the hinges' pull on the hub is a spring. How pitch and roll cross in the
blades' own flapping is left out.

**The engines** give what the rotors take, and more for a speed that is short, up to their power in this air. The tail rotor is
geared to the main one, so there is one speed. Without the power the rotor's own energy is spent, in about a second and a half for a
UH-60 with its lever up, and in a descent the air pays instead: the inflow is negative, and so is the torque.

**The ground** adds Cheeseman and Bennett's 1/(1 - (R/4z)²) to the lift, less the faster the wake is left behind, with the height
held over half a radius.

**The attitude hold.** The stick asks for a pitch and a bank, not a load factor, and the pedals for a turn. The angle's error asks
for a turn, the turn's for a moment, and the moment, over what a radian of the disc makes, for the stick. The disc's lag and the
wind's tilt are taken out ahead. Three things came from flying it:

- Held level it slid off to the right, at 0.45 m/s², by the tail rotor's push, and forward or aft by where the disc rests. It now
  leans against both, watched over a second, as a pilot does.
- Let go below 8 m/s it leans up to 0.15 rad against its speed over the ground, and stops. That fades out by 20 m/s, where the
  coordinated turn fades in: with the turn alone, a slow drift to the side swung the nose round.
- With under 0.7 of its weight on the rotor, on its wheels, the hold lets go of the stick, or it winds up against the ground and
  tips over.

**Checked**, in `test/helicopter.test.ts`: the hover's power over the least momentum allows (1.2 to 1.65), a hands-off hover that
stays within 5 m for 20 s, the pedals' rate, a banked turn, an autorotation, and the ground's help.

**Left out**: the downwash on the body and the tail plane, the tail plane itself, the rotor's own drag along the disc, blades that
stall on one side in fast flight. Blades past their stall drag by the same curve as before it, so a rotor slowed to half its speed
spins up again in a descent where a real one would stop.

## What an aircraft is, once everything about it is worked out

`Aircraft` is plain numbers and typed arrays, nothing from three: it is
made once, on the main thread, from the model and the engines, and copied
whole to a worker. The stepping reads it and never writes it

The body's axes are three's: x out along the right wing, y up, z aft. The
aircraft flies along -z. Turns are about them, so nose up is positive about
x, nose right negative about y, right wing down negative about z

## The worker's end: import this in a worker's file, and nothing else

It steps the aircraft it is started with when asked, and hands back where
they are

## The wheels on the ground

The page asks the app how high the ground is, as a function cannot cross to a worker, and sends a plane for each aircraft with
its controls. A frame is a few metres of runway, and the plane goes on past them.

A leg is a spring and a damper along the ground's normal, nine times as stiff on its stops. The model is taken to be drawn as it
stands, so a leg has already given half its travel there, and its stiffness is the weight that it carries over that. Those
weights are loads that vary evenly over the ground, hold the mass up and turn it neither way.

A tire holds within a circle, its load times the friction: the brakes take up to 0.8 of it, as an anti-skid would have it, and
what is left holds sideways, all of it from a slip of 8°. Both fade to nothing at a crawl, over 0.1 m/s, so an aircraft parked on
a slope creeps by millimetres rather than shakes. The full pedals ask for 2 m/s² across at most, or the nose wheel would tip it.

Near the ground the wingtips' vortices wash the wing down less. The share of the downwash that is left at a height `h` for a span
`b` is Raymer's `33 (h/b)^1.5 / (1 + 33 (h/b)^1.5)`. The air is turned up by what is lost before the surfaces see it, which
gives both the lift that is gained and the drag that is spared, for a measured aircraft and a captured one alike. How the ground
moves the lift along the chord is not in it.

## The skin on the ground

With a file of `collision-capture` the belly, the tail and the wing tips touch as well, by the few points that a plane can reach: see
[collision-capture.md](collision-capture.md). Higher over the ground than the furthest of them there is one comparison to make.

Each point is a spring and a damper on the mass that it feels, `1 / (1/m + (r × n) · I⁻¹ (r × n))`: a wing's tip feels a tenth of
the aircraft, and a spring made for all of it would throw it. Those that touch at once share the push, so a flat belly on ten
points is no stiffer than on one. The spring gives 1 cm under the weight, and both are held down for long steps, to where a step
of a thirtieth of a second still settles.

It slides at 0.2 of the load, what aluminium skins measured on a runway; carbon ones were at 0.10 to 0.15 (Jackson,
[NASA TP-2520](https://ntrs.nasa.gov/citations/19860003848)). The friction is never more than stops it, so it lies still. From 70 m/s with its
engines idling the docs' fighter slides for 46 s.

What is reported is the frame's: the hardest load and the fastest a point came in, over all of its steps, as a hit is over in
a few. Nothing breaks: the model says how hard it hit, and the app what that does.

On the docs' fighter, a captured one with 53 points, in Node on a cloud machine, the least of 60 runs of 400 steps:

| where                | without | with   |
| -------------------- | ------- | ------ |
| 3 000 m up           | 7.2 µs  | 7.3 µs |
| 8 m up               | 7.3 µs  | 7.5 µs |
| sliding on its belly |         | 9.6 µs |

## The control system near the ground

With weight on the wheels the g it asks for elsewhere means nothing, since the runway carries the aircraft. The stick lifts the
nose at 0.2 radians a second then, up to half the greatest angle of attack, and let go it comes down. The pedals also hold the
heading: the docs' fighter turns away from the wind by itself, and a crosswind took it off the runway in four seconds.

A surface at the tail lifts as it moves. Slow, a full elevon is worth half a g for an instant, and chasing that made the
aircraft nod by 0.7 g without end at 80 m/s. So the g that is held leaves out what the surfaces lift beyond where they have
rested for the last second, and it settles in three.

## The rough air an aircraft flies through

The gusts are those of core's `CameraShake`: MIL-F-8785C's, with the same noise, scale and dial, so that the camera and the
aircraft can share them. Each of the three axes has its own. Below 1,000 ft the ones along the ground are stronger than the one
from it by `(0.177 + 0.000823 h)^-0.4`, `h` in feet, the same standard's: 1.9 times at 3 m. They are added to the air past the
aircraft in its own axes, all of it at once, and the lift, the angle and the slip follow.

The model writes the gust that it flew through to the shared flight. A `CameraShake` that finds one there shakes by it, and by
its own noise otherwise. It is read once a frame and held, where its own noise moves 240 times a second.

## What it carries

`carry` adds up the drag, the mass and the inertia of what is on, once, when it changes. A step reads the sums, so ten stores cost
what one does.

The state goes on following the clean aircraft's centre of mass, and the forces are turned to the middle of all of it. So the
model does not jump when a store leaves: only what pushes it changes. What that leaves is that the clean centre swings
round the other one, `ω̇ × r + ω × (ω × r)`, which `step/move.ts` adds. A test flies an aircraft with a store beside one
built heavier, with its centre and its inertia moved by hand, and both end up in the same place.

A store that hangs on one side also couples a roll with a pitching, by the products of inertia, which are left out: the
inertia is three numbers. So is the inertia of a store about its own middle. For 900 kg three metres out on 15 tonnes, both are
a few percent.

## Fuel

What is burned is part of an aircraft's state, so two of one kind can have different tanks. The moments of inertia go down with
the mass, as if the fuel were spread like the rest of it, and the centre of mass stays: where the tanks are is not known.
