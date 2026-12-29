# How `@aeronautic/countermeasures` works

The reasons and the physics behind the code, moved out of its comments. Each section is named where the code points to it.

## The flares

One aircraft's flare dispensers, and the flares they let go: thrown at
the cartridge's speed, slowed by their own drag, falling, and burning
with an MTV flame's light, seen with the glare the eye gives it through
the day's air.

Add `countermeasures.group` to the aircraft's model, and call `fire()`.
It needs three's `WebGPURenderer` (either backend) and reads the scene's
depth, so a flare behind the airframe has no glare.

## Chaff: a cartridge of dipoles

A chaff cartridge holds millions of aluminised glass fibres, each cut to
half a radar's wavelength: 7.5 to 75 mm over 2 to 20 GHz, 25.4 µm thick.
The cartridge throws them into the airstream, which tears the packet
apart layer by layer: a cloud forms in a fifth of a second, about 1.75 m
wide and 11 m long at 244 m/s (US patent 4,653,403). A fibre that thin
is stopped by the air within a metre, so the cloud stays in the air it formed
in as the aircraft flies on, sinking slowly, and the air's turbulence
spreads it as it does the smoke

To the eye it is a faint grey puff: all those fibres stop light with
their shadow, π d L / 4 over every orientation, under 2 m² for the
cartridge, and their aluminium sends on 0.91 of it. A convex mirror turned
every way scatters the same way in every direction, so on the whole it is
lit with an isotropic phase. But each fibre is a mirror cylinder: it sends
a source's light on a cone round its axis, and only the fibres whose axis
is square to the half way between the source and the eye send it to the
eye. Those few carry all of it: the cloud glitters, the more where it is
thin. One camera-facing quad a cloud, its depth a Gaussian across both its
axes, each pixel's glints drawn as so many as fall in it

## The RR-178

Chaff payloads by name.

The RR-178's dipoles total 88,775 m (Dalkıran, Bilkent University),
aluminised glass a mil thick, 25.4 µm, the usual. Glass is 2540 kg/m³
and aluminium 2700: 2600 for the two, so the cartridge throws 117 g, a
little under the third of a pound US patent 4,653,403 gives. Its cuts
span 2 to 20 GHz, 7.5 to 75 mm, 24 mm their geometric mean. Aluminium
reflects 0.91 of visible light. The patent's cloud is 1.5 to 2 m across
and 10 to 12 m long at about 800 ft/s, formed in 200 ms. The throw is
taken as the flare's, the same impulse cartridge: an estimate

## How fast a dipole falls

How fast a dipole falls once the air has it, broadside, as inertia turns
a falling rod. Its Reynolds number across it is a few tenths: the air's
wake reaches only a few of its diameters, far short of its length, so
each length of it is a cylinder in Oseen's flow, with Lamb's drag
4πμU / (½ − γ − ln(Re/8)) a metre, against its weight. One-mil chaff is
measured to fall at 0.18 to 0.3 m/s at sea level, about twice that at
40,000 ft (Stine, 1980); this gives 0.18 and 0.28.

## How level the fibres lie

How far from level the fibres lie once the cloud has bloomed. Falling,
a rod's own wake turns it broadside, at about (U / L) Re_L / ln(L/d)
times the tilt (Khayat and Cox, 1989), while the air's eddies shake it at
their tumbling rate. Shaken at random, held back that fast, it keeps a
tilt whose variance is the one over twice the other. The theory is for a
Reynolds number along the rod below 1, and a falling dipole's is a few
hundred: its order-one constant taken as 1, an estimate.

## How much of the cloud faces the eye

The density of the fibres' axes square to a direction h: ∫ P(a) δ(a · h)
over every axis a. A mirror cylinder's surface faces every way square to
its axis, so this is how much of the cloud's mirror faces h, and the
light it sends the eye, and the share that glints, go with it. Axes turned
every way give ½. Level ones, turned every way about the vertical and
tilted by a Gaussian of σ, give e^-z I₀(z) / (σ √(2π) |hY|), with
z = cot² η / 4σ² for h's elevation η: 1 / (π cos η) far from the vertical,
many times more near it, where the cloud is a sheet of level mirrors.
The tilt is taken small, up to `MAX_TILT_RADIANS`.

## The flare's grain and its light

A decoy flare: a grain of magnesium, Teflon and Viton (MTV) that burns as
hot as a jet's exhaust and many times as bright, thrown from the aircraft

The grain burns from every face at once, each face receding at the
composition's linear burn rate, so a block a × b × c is (a - 2rt) ×
(b - 2rt) × (c - 2rt) at t, and burns out when its thinnest side is gone.
What it burns a second, the mass rate, is the density times the rate times
the burning surface; what it radiates is that times the composition's
efficiency, as Debnath et al.'s Eq. 1 has it, I = ṁ Hc F ε / 4π, measured
as one number in W s/(sr g)

That intensity is in a seeker's band. The flame's temperature carries it
to the eye: a graybody's luminance over its radiance in the band is the
candela each W/sr of the band brings, and the band's intensity over its
radiance is the flame's area

Thrown, it is a small dense block in the airstream: its own drag slows it
from the aircraft's speed within a second or two, while gravity pulls it
down. A tumbling convex body shows, on average, a quarter of its surface
to the flow (Cauchy's formula), and a block's drag coefficient on it is a
cube's, about 1.05 (Hoerner, Fluid-Dynamic Drag, 1965). As it burns it
gets lighter and smaller, and slows faster

## The MJU-7A/B

An MJU-7A/B class flare, the 1 × 2 × 8 inch cartridge most western
fighters carry, as Chemring's drop-in CM 218 is published: 253 g of MTV
in a 51.8 × 24.6 mm case. The grain fills the case less its walls, a
millimetre each side, pressed to the mixture's theoretical density

It burns as Debnath et al.'s baseline MTV1 does (CEJEM 22(2), 2025):
3.86 mm/s, 179 W s/(sr g) between 1.8 and 2.6 µm. An MTV flame is 2000 to
2200 K, emissivity about 0.95: the middle of that. US patent 5,400,712
measured its ejection at 99.5 ft/s

In thinner air it burns slower, as MTV's rate goes with the pressure to
the 0.094 (strand burner, 0.15 to 1.15 MPa, Nihon University's
Mg/Teflon/Viton). The igniter takes a moment: 0.1 s, an estimate

Its smoke is what it burns to: the Teflon's fluorine takes the
magnesium it can to MgF₂, its carbon is left as soot, and the rest of
the magnesium burns in the air to MgO. A kilogram's 500 g of Mg and
450 g of C₂F₄ give 561 g of MgF₂, 108 g of C and 466 g of MgO: 1.13 kg,
its 50 g of Viton left aside. A white oxide smoke stops about 2 m² a gram, scatters about
0.8 of it, the soot taking the rest, and sends it on forward with a g of
0.6, its particles a fraction of a micron: all three estimates, there
being no measurement of an MTV flare's smoke

## The light left at the grain

The share of the flame's light that stays at the grain at a speed
through the air. Radiation from the flame competes with the airstream
carrying its products off, at a rate that grows with the speed, so the
share is 1 / (1 + v / v½): what static tests measure when still, half at
v½. The form is the competition's; v½ is an estimate (see the make).
What carries them off is the air's mass flux, ρ v, so v½ is sea level's
and grows as the air thins

## A flame as the eye and a seeker see it

The flame of a magnesium–Teflon flare is a cloud of hot carbon and
magnesium oxide, so dense that it radiates near enough as a graybody:
Planck's law at its temperature, times an emissivity a little below one.
Its makers measure it in a seeker's band, 1.8 to 2.6 µm; the eye sees it
through the photopic curve. One temperature ties the two: the ratio of
what the flame gives the eye to what it gives the band is the ratio of
those two integrals of Planck's law, whatever its size or emissivity. And
the band's intensity over the band's radiance is the flame's area

## Hidden by the opaque scene, drawn in a pass of its own

In core's volume pass the flames, the smoke and the chaff are drawn into
a scene of their own, with nothing in its depth buffer: the airframe in
front of them is in the opaque scene's. Its depth, as the pass gives it,
hides them where it is nearer

## A dispenser program: what one press of the button lets go

A countermeasures dispenser set (the ALE-47's, say) fires to a program the
crew or the threat picks: a burst of so many flares, so far apart, and a
salvo of so many bursts, so far apart. The dispensers take turns, so the
flares leave from both sides and the pattern is as wide as the aircraft.
A program throws flares against infrared seekers, or chaff against radars

## The flare's smoke

What the flame burns to is left in the air: magnesium's oxide and
fluoride, and the Teflon's carbon, a white smoke laid along the flare's
path through the air, where it stays as the aircraft flies on. Along its
path it holds the mass the grain burnt there, ṁ / v a metre; across it the
air's turbulence spreads it, as Richardson's law spreads two points apart:
σ² = σ₀² + ½ ε t³, from the flame's own width. Before that the wake of the
flare itself stirs it: its drag over its speed and the air's density is the
push of a round wake, which widens as t^1/3, as a missile's smoke does. That
is 0.3 m a second after a release at 250 m/s. Its optical depth through its
middle is κ λ / (√(2π) σ), the cross-section a Gaussian's

It is drawn with the puffs of a missile's smoke, from core's `src/puffs`:
the same texture, material, shadow and light scattered again. It was a ribbon
facing the camera until then, which looked like a grey rope by day. Three
things differ:

- **Where the puffs are.** The flare leaves a point every tenth of a second or
  so, which the wake carries, and how many puffs follow it is settled then. A
  puff keeps its name and its instant, so it stays where it is in the air as
  the flare flies on. Between two points the flare is taken to slow evenly.
- **How many.** A trail has a budget, 384 at `high`. A flare leaves fast and
  soon falls at its terminal speed, so each stretch takes the share its length
  is of what is still to come. Shared by need alone, the first half second
  took them all and the rest was a string of beads.
- **The flares' own light.** Each burning one is the brightest source by far
  near it. The CPU sums them at each point, and writes the light a puff
  scatters in a row more of the texture. The haze is a uniform, as the puffs
  are laid from the camera.

Laying 64 trails, the most at `high`, takes about 3 ms a frame, and the eight flares
of one program well under half a ms

## The flame's trail

In the airstream the flame's hot products are left in the air as the
grain flies on: each stays where it left the grain, glowing as it cools,
so the trail lies along the flare's path through the air, behind it, as
long as its speed times how long they glow. Its light falls off along it
as they cool, an e-fold each speed × glow time, and so does their colour:
where the light has fallen by e^-f, the products are as hot as a graybody
whose luminance has, and redder.

It was a flat ribbon three e-folds long, 37 m at 250 m/s with a glow time of
0.05 s, with hard sides and a blunt end. Beside the puffs of its smoke it looked
like a strip of paper. No film gives the length, so the glow time is still an
estimate, now by eye: 0.0175 s, a flame some 9 m long at release. The same light
is in a quarter of the length, so it is four times as bright.

It is now a line of Gaussian balls of hot products, each dimmer than the one
before as (1 - x/L)², summed along the line in closed form with error functions.
(1 - x/L)² starts as an e-fold each L/2 does and ends at nothing. A sum of balls
has soft sides and ends, and from right behind it is a ball. It gives the same
light from every side. Its σ is the flame's radius over √2, which has the disc's
area. Where it would come out brighter than a flame at its temperature it
levels off, as the products hide each other: 1 - e^-τ of the graybody's luminance.

The shader turns the quad in each eye's own view, so a headset's two eyes see
it from their own places, and the depth test hides it there.

**It is unsteady.** Its length flickers by three sines of the flare's age, a
quarter either way, so a replay flickers alike. Its light does not.

**It catches and dies down**, `flameStrength`: over 0.08 s as the fire spreads over
the grain, and over the last 0.5 s, when a tumbling grain that burns unevenly
goes through in patches. The grain's surface alone would end the light at a
quarter of its peak, and the glare went out in one frame. Both times are
estimates. Only the light is scaled, and the glare, the scene's lights and the
light on the smoke with it. The smoke is what the grain burns, and stays

## Carried by the wake

What is let go is let go in the wing's wake. The pair of vortices is the one
contrails sink with, `wake` in core: π/4 of the span apart, each with
Γ = n m g / (ρ V b₀). It takes the mass and the span and not the wing loading,
because the area cancels: only the span spreads the lift. A captured shape gives the
span, nothing but the app the mass.

**Sections.** The aircraft leaves a section of the wake every 0.05 s, with the way
it flew, its lift's way and its wake then. They are a linked list, and what is
carried holds on to its own: a section nothing holds is collected, so there is no
length of history to choose. Leaving one allocates, twenty times a second and
only with something in the air. A section is not interpolated with the next: at
9 g and 250 m/s they are 12 m apart on a 700 m radius, which puts the pair
0.1 m off, against its 11 m.

A flare flies on along the wake, so it walks up the list as it passes each
section's plane. Chaff and smoke stay in the one they were left in.

**The flow** round each is a Lamb–Oseen vortex. Its core, the radius of the fastest
flow, is 1 % of the span: Delisi et al. (AIAA 2003-3811) found that behind
a 727, a 757, a 767, a C-130 and airliners landing at JFK, and say that simulations'
usual 5 to 12 % is too large. Such a vortex's vorticity is a Gaussian, so its flow
averaged over a Gaussian cloud is its own with the variances added:
v = Γ / 2πr (1 − e^(−r² / (r₀² + 2σ²))). So a cloud wider than the core is not
spun by a flow it only touches.

**The step** turns the point round each vortex by the angle the air turns there, both
from where it started, and adds the two. A plain Euler step flings out whatever
circles a core: at 7 g half a metre out it turns nearly five radians a frame. Turning
one after the other drifts sideways, as two turns do not commute.

**The end** follows contrails' `wakeDescent`: the strength falls as the descent does,
cos(N t), or the pair would leave what it carries behind. Once linked, contrails
stop the sinking at once; here that would show, a cloud halting mid-swing, so it dies
as e^(−t w₀ / b₀), an estimate.

**The lift is bounded** by the air there is to throw down: the circle the span draws, at
the airspeed, turned straight down, ρ V² π b² / 4. Γ goes as 1/V, and without the
bound a hovering aircraft would have an endless one.

A flare feels the wind of the wake through its drag. It falls at 28 m/s, out of a 1 g
wake within a second.

Left out: the winding and stretching of a cloud, its spreading by the wake's own
turbulence, the sheet before it rolls up (it goes down at Γ / b all along the span,
and the middle of the pair at 8 Γ / π² b, 0.81 of that: close enough), the
bound vortex, and the jets. Carrying 2048 points of smoke, the most at `high`, costs 0.25 ms
a frame.

## The dials split the way the physics does

A dispenser is where it is and which way it throws. The flare is its make: its grain, its composition and its
cartridge. The flight is how the aircraft moves through the
air when one leaves, which the flare starts from; the air is the day the
flares burn in, thin or thick, clear or hazy. The look is the eye: the
exposure and whose glare
