# How `@aeronautic/contrails` works

The reasons and the physics behind the code, moved out of its comments. Each section is named where the code points to it.

## One aircraft's contrails, drawn as one mesh in the scene

As wing-vapor's, the mesh carries itself: it reads the object it follows
and the camera from its own onBeforeRender. The physics, whether the
exhaust condenses, where and how much ice it holds at each age, is worked
out whenever a dial changes; each frame only lays the trails back along
the aircraft's path through the air, a few hundred points

## Water at cruise altitude: over ice, and over water far below freezing

Core's Magnus fit is good from -40 to 50 °C, where wing vapour lives. A
contrail forms at -40 to -70 °C, where it drifts by several per cent, and
what decides whether a contrail lasts a second or an afternoon is a few per
cent either side of ice saturation. So the saturation pressures here are
Murphy and Koop's (2005), over ice and over supercooled water, good to a
tenth of a per cent down to 123 K. The vapour the air carries is still
core's, so the day is the one every other package flies through

## The trails, drawn as the eddies they are made of

Each puff is a Gaussian blob of ice, so what a ray meets of it is summed in
closed form: its closest approach sets how much, and an error function
clips it at the camera and the scene. A square is only where to work it out

## The exhaust, mixing into the air behind the aircraft

An engine puts out hot, wet gas. As it mixes with the cold air round it the
mixture cools and dries along a straight line in temperature and vapour
pressure, the mixing line, because both the heat and the water are diluted
by the same air. Saturation pressure curves upward with temperature, so a
steep enough line, wet enough exhaust in cold enough air, crosses it: the
mixture passes water saturation on the way, droplets form on the soot and
freeze at once. That is the Schmidt–Appleman criterion, with Schumann's
(1996) correction that the heat spent pushing the aircraft never warms the
plume

How fast it mixes is measured: in more than seventy encounters behind
airliners at cruise, the mass of air a kilogram of fuel's exhaust has mixed
with grew as N = 7000 (t / 1 s)^0.8, from 6 ms to three hours (Schumann et
al., 1998). Everything else follows from N: the plume's temperature and
water, its width, and the ice in it, held at ice saturation as the crystals
take up or give back vapour far faster than the plume changes

## The plume, drawn as the eddies it is made of

A plume is not a smooth Gaussian at any instant: that is only its mean.
It is turbulence, blobs of exhaust and the air they have taken in, and
what a probe on a jet's axis reads wanders round its mean by about a
quarter: Dowling and Dimotakis' 0.23, the same at every Reynolds number
they measured. So each trail is drawn as Gaussian puffs, each the size of
an eddy, scattered round its axis: their mean is the plume, and how many
there are to a metre is what sets that quarter

Puffs of mass μ, width σₚ, scattered about the axis with a spread s, at λ
to the metre: on the axis the ice's mean is λ / 2πs² over the puffs'
shapes, and its variance λ / 2πs² ∫ b², ∫ b² = (4π σₚ²)^-3/2. So

I² = 2π s² / (λ (4π)^3/2 σₚ³), s² + σₚ² = σ²

and with the plume's spread shared evenly between where its eddies are and
how big, σₚ = σ / √2, λ σ = 3.77: about four puffs to each width of
plume along the trail

Each puff is left in the air at one instant and stays in it, so it is laid
at its own age, back along the path flown. The instants are a grid in
time, a power of two seconds apart, as close as the plume's width asks:
closer while it is thin, twice as far each time it has doubled. As a
stretch of trail ages into a coarser grid, the puffs that are not on it
fade, and those that are take their ice: nothing jumps, and a puff is the
same puff, at the same place in the air, for as long as it is drawn

## How much thrust the engines have left at altitude, and what reheat costs

A gas turbine run at the same corrected speed, in the same flight Mach
number, passes the same corrected flow: its thrust scales with the total
pressure at its inlet, δ₀ = p/p_SL · (1 + 0.2 M²)^3.5. That is Mattingly's
lapse for a low-bypass, mixed-flow turbofan, up to the throttle ratio, the
total temperature θ₀ = T/T_SL · (1 + 0.2 M²) its controls hold the turbine
at; past it the turbine runs out of temperature and the thrust falls the
faster, by 3.5 (θ₀ − TR)/θ₀ at maximum power and 3.8 at military, dry
(Mattingly, Heiser and Pratt, Aircraft Engine Design, 2nd ed., 2002,
eq. 2.54)

At 11 km and Mach 0.85 that is 0.36 of the sea-level static thrust

Reheat burns fuel in the exhaust, at the pressure the turbine left it at, so
far less of its heat becomes thrust: the same engine's consumption at
maximum power over military is (1.6 + 0.27 M) / (0.9 + 0.30 M) (ibid.,
eq. 3.55), 1.8 standing and 1.6 at Mach 0.85

## The drag it flies against, estimated or captured

Dry, the thrust is the drag. Without a file it is the polar of a jet cruising for
range: the weight over `liftToDrag`, times (3 + n²)/4. That is right at one speed.
`drag`, from a `.flight` file by flight-model's `capturedDrag`, has the lift and
the drag at each angle of attack and Mach number, so `readDrag` raises the angle
from level until the lift carries the load and takes the drag there. It does so at
the two Mach numbers about the flight's and goes between them. Past the most it can
lift, the drag stays at the top of the lift. It uses the load factor and not the
flight's angle, which an app may not write.

On the docs' fighter at 20 t, 10 km and Mach 0.85 the lift over drag is 11 in
cruise, where the estimate has 9, and 7.6 at 3 g. But at 3 g both ask for more than
the 59 kN the engines make dry there, so the trail is the same: up to 2.5 g the
thrust is 19 % less to 12 % more, and the difference shows from Mach 0.95 on, where
the waves' drag was missing. The look-up is lost in the 80 µs that working
the plume out again takes.

## Where each engine's exhaust is, laid in the air the aircraft flew through

The exhaust is left in the air and stays there, sinking with the wake and
spreading, while the aircraft flies on. So a trail is the engine's own path
through the air: straight in level flight, a curve in a turn. The air, not
the world, is what it is laid in: the path is the aircraft's attitude every
frame and its airspeed along its flight path, integrated, so a model held
still in a showcase trails the same as one flown through a game's world

Unlike a tip vortex, a contrail is told by its age: how far it has mixed,
how far it has sunk. So the history is kept by time, and each frame every
puff is laid back along it at its own age, exactly where the exhaust of
that age is, and handed to the shader in the aircraft's frame now

## The dials split the way the physics does

`ContrailAirframe` is what the aircraft is: how heavy, how wide, how clean,
how thirsty its engines are and where they are. Lift sets the wake that
carries the exhaust down, and drag the fuel it burns

`ContrailFuel` is what it burns: how much water and heat a kilogram of it
gives, and how many crystals its soot makes

`ContrailFlight` is what it is doing, the throttle with it: a lit
afterburner burns several times the fuel, and lays its trail with all of
that fuel's water. `ContrailAir` is the day. Whether a
contrail forms at all is in the air's temperature; whether it lasts is in
its humidity over ice

`ContrailLook` is how it is lit. Ice is white because it scatters every
colour alike, so what it looks like is the sun's and the sky's light

## Where the exhaust goes: down, with the wake

The wing's lift leaves a pair of counter-rotating vortices behind it, π/4 of
the span apart for an elliptically loaded wing, each carrying the whole
wing's circulation. Each pushes the other down, so the pair sinks, at the
speed one induces at the other's distance. The exhaust is caught by them:
wrapped round the nearest core within about the time the flow takes to turn
it round that core, and carried down with it. So two engines or four leave
two trails, and they lie below the aircraft's path, not on it

The pair sinks into air that grows lighter with height. Displaced down into
denser air it is buoyant, and the stratification stops it within a quarter
of its own buoyancy period: a hundred-odd metres at cruise, as observed

Nor does the pair last for ever. The air's turbulence bends the two
vortices into the Crow instability until they touch and link into rings,
which break up: the wake is gone, and the exhaust it carried stays where
it was left. How long that takes, in the pair's own time b₀ / w₀, falls
with the turbulence measured against the pair's descent. A pair that sinks
fast, from a hard pull, lives a short time, and so sinks about as far as a
gentle one: a few of its spacings

Pulled negative, the lift is down: the vortices turn the other way and the
pair rises, the way the lift does not

## What a missile's motor leaves

It is in this package, not one of its own, because it is the same thing drawn:
Gaussian puffs left along a path in the air, on grids a power of two seconds
apart, lit the same way. `src/missile` has its own path, width and optics, and
shares the puffs, the texture and the material. Those are in core's
`src/puffs`, as the flares' smoke is drawn with them too

Two things differ from an aircraft's contrails. A missile's trail outlives it,
so it is laid in the frame of the air (`object`, the world by default), from
the nozzle's positions, not back from an aircraft through its airspeed. And there are
several at once, each lit and burnt out at its own time, so each has its own
ages and its own stretch of the one texture, drawn in one call

The solids are the propellant's products. Aluminium burns to alumina, 1.89 kg a
kilogram, so 18 % of it leaves 0.34 kg a kilogram of propellant. Perchlorate
gives 0.23 kg of water a kilogram and its rubber 1.0, which with their heats of
formation gives the water and the heat of each: 70/12/18 of perchlorate, rubber
and aluminium for `aluminized`, 87/12 and a per cent of solids for
`reducedSmoke`. `minimumSmoke` is nitramine and nitrate ester, about the middle
of theirs. The heat counts what burns on in the air

The smoke's extinction, 700 m²/kg, is alumina's 1.5 Q / (ρ d) for particles a
micron across. That size is an estimate and the number most worth measuring:
large boosters' alumina has a mass mean of 8 to 11 µm (NASA, RSRM and MNASA
motors), while at the edge of a small motor's plume the Sauter mean is 0.15 µm
("Measurement of submicrometer Al2O3 particles in
plumes", Applied Optics 32(33), 1993). The albedos are estimates too

The motor is the Sidewinder's Mk 36 as commonly published, 2660 lbf for 5.23 s,
and the 27 kg of propellant that takes at 235 s of specific impulse. The nozzle
is an estimate

Its width comes from the momentum it leaves. A motor pushing with T at a speed U
leaves P = T / U of momentum in each metre of air, whose wake spreads as any
round wake with momentum does, as its age to the 1/3. With Tennekes and Lumley's
constant eddy viscosity ν = Uₛ σ / R_T, R_T = 14.1, and a Gaussian Uₛ = P / (2π ρ σ²),
dσ²/dt = 2ν gives

σ³ = 3 P t / (2π R_T ρ)

0.8 m after a second at sea level, 1.1 m at 10 km. The missile's drag, which takes
some of P back, is left out: it is a small part of the thrust while the motor
burns. The air's turbulence then adds ½ ε t³, as for the flares' smoke

Its water condenses by the same criterion as a jet's, `plumeFormation` with the
propellant for the fuel, at the dilution that width gives rather than the one
measured behind airliners. What it stops of the light depends only on that
dilution, the day and the propellant, so it is a table, read once a puff

Left out: the hydrogen chloride of a perchlorate motor, which takes up water in damp air
well above a contrail's temperatures and is what a reduced-smoke motor's
secondary smoke is in winter at low level; the flame's light on the smoke;
its rise, from its heat; and a boost and sustain motor's two thrusts, unless
the app changes the settings as it burns

Smoke older than `thinningAfterSeconds`, 6 by default, is laid as if wider
than it is, up to four times, so its grids are coarser: each puff is bigger and
takes the ice of those left out, by the same fade as any change of grid, and its
size against the plume keeps the plume's wander. Only the drawing changes, not
the width or the light. With eight default motors it halves the puffs 15 s after
launch and quarters them at 25 s. The area their squares cover, counted over and
over, falls by about 40 % at 15 s and 70 % at 25 s; nothing changes before 6 s.
From 3 s instead, trails 15 s old a few hundred metres away looked beaded. It is
by age alone, not distance, so that a puff never moves as the camera does

The puffs' grids are fixed for each motor at Mach 2 or so, since a grid that
followed the speed would move every puff as the missile accelerates. They
are fitted to the burn, when the most puffs are in the air. Below 20 m/s a
motor's smoke is laid as if at 20: this is not a launch pad's cloud

Sources: Tennekes and Lumley, A First Course in Turbulence, 1972, ch. 4; Meunier
and Spedding, J. Fluid Mech. 552, 2006, for the momentum of a propelled body,
|thrust − drag|.
