# How `@aeronautic/wing-vapor` works

The reasons and the physics behind the code, moved out of its comments. Each section is named where the code points to it.

## What the wing does to the air, in the handful of numbers the vapour needs

The lift, from the planform: DATCOM's lift slope for the attached flow and
Polhamus's suction analogy for what a swept leading edge's vortices add.
Then the lift's circulation, which is what a vortex is, and where on the
wing the leading-edge vortices burst. All of it textbook, none of it CFD:
good to ten or twenty per cent, which is far better than the eye can tell
in a cloud that appears or not on a degree of dew point

## Vortex breakdown

The angles of attack at which the leading-edge vortex bursts at the trailing
edge, and at the apex.

A vortex with too little axial flow for its swirl stagnates and bursts into
a fat, turbulent wake: vortex breakdown. It reaches the trailing edge first,
then marches up the wing as the angle grows, and a more swept edge holds it
off longer. The angles are those that Wentz and Kohlman measured on deltas
swept 50 to 80 degrees ([NASA CR-98737](https://ntrs.nasa.gov/citations/19690005430),
figure 7), carried on to 40: 13 at the trailing edge and 33 at the apex for a
60 degree delta, 29 and 48 for a 70. In between it leaps forward and then slows,
as a square root, which is within an eighth of the chord of AGARD-B's.

## How deep the leading-edge vortices' wells are

Set on the pressures measured on AGARD-B's skin, a 60 degree delta
([the paper](https://link.springer.com/content/pdf/10.1186/s42774-025-00213-8.pdf),
figure 20). A thin vortex of the circulation that the vortices' lift asks for,
which was drawn before, sucked a third as hard at 10 degrees and put its peak
at the edge.

- **The depth** is `EDGE_SUCTION` times the root of the attached lift times the
  vortices', as a pressure coefficient, eased into an expansion to twice the
  speed of sound.
- **The width** is a share of the local semispan, `leadingEdgeCoreRadius`: the
  whole rolled-up sheet turns, not a thread in its middle. It is that wide from
  the angle AGARD-B had at 10 degrees, over the edge's own angle to the stream,
  and narrower in proportion under it.
- **Burst**, it is a third wider and loses 0.45 of its strength.

| Mach, angle | ahead of the trailing edge | measured | drawn |
| ----------- | -------------------------- | -------- | ----- |
| 0.3, 10°    | 0.69 of the exposed chord  | 1.65     | 1.26  |
| 0.5, 10°    | 0.69                       | 1.5      | 1.19  |
| 0.5, 10°    | 0.46                       | 1.4      | 1.44  |
| 0.8, 10°    | 0.46                       | 1.2      | 1.35  |
| 0.5, 14°    | 0.46                       | 1.8      | 1.48  |
| 0.8, 14°    | 0.46                       | 1.35     | 1.33  |

With wells as deep as life the air condenses at 20 % humidity from about 4 g at
180 m/s. A real one may show less: the drops need time to grow, and here they
are there at once.

## What happens to a parcel of air the aircraft drops the pressure on

Air sweeping past a wing, round a vortex or over a supersonic pocket has its
pressure dropped in well under a millisecond. Nothing has time to conduct
heat in or out, so it expands adiabatically and cools: by about a degree
for every one and a quarter per cent of pressure, near the ground. Cool it
past its dew point and the vapour in it condenses on the aerosol that is
always there, and that is the white

The condensing vapour gives up its latent heat, which warms the parcel back
towards its dew point and holds the cloud to far less water than a dry
expansion would suggest. So the parcel is solved on the moist adiabat: the
temperature at which the heat the vapour gives up is exactly what the
expansion took. When the pressure recovers, behind a shock or out of a
vortex, the droplets evaporate as fast as they formed, which is why vapour
ends in a hard edge rather than drifting away

## Solving the moist adiabat

The heat balance cp (T - T_dry) = L (w - w_s(T)) rises monotonically with
T, negative at the dry adiabat and positive at the free stream's own
temperature, so the root is between them. It is convex too, w_s curving
up, so Newton's steps from the warm end only fall towards it: a handful,
where halving takes forty, and the table has hundreds of parcels

## From six depth views to a wing and a body

Looking down on the aircraft, every column of pixels across the span is one
station of the wing: where its leading and trailing edges are, and from the
views above and below, its thickness and the height of its mid-plane. Where
the wing meets the body is where those stop behaving like a wing: the
leading edge jumps forward to the nose, or the section gets far thicker than
the wing outboard of it. Inboard of that the wing is carried through as a
straight fit to the outer wing, the theoretical root

The body is the part inboard of the root. Its cross-section at every
station along it is the depth between the views above and below, summed
across it, and its size for the vapour cone is the round body of the same
largest area

## Smoothing along the span

How far along the span the table is smoothed over, as a share of the
semispan. The pressure field over a wing cannot jump from one station to
the next: the flow evens a step in the planform out over a span of the
order of its chord. A table that kept one, a body's aft end or a fin's root
ending at one station, would draw a wall of vapour standing on the span

## The pressure field, as TSL

Node for node what `vaporField.ts` works out on the CPU, where it is tested.
Every point is in the airframe's canonical frame, metres from its origin,
x aft, y up and z out along a wing; z is folded here, so one evaluation
covers both wings

## The noise the moisture is patchy with, as TSL

Value noise, for nothing about a patch of moist air needs better. It was eight hashes and seven mixes, twice a sample. It is
now one look at a texture of 32³ random bytes (`src/latticeVolume.ts`), made on the page so the package carries no assets:
the texture unit does the mixes, at a place already eased as the noise eases it. It repeats every 32 cells, further than
the fog over a wing reaches. The spray is torn with the same texture

## Where the tip vortices are, laid in the air the aircraft flew through

A vortex is shed into the air and stays there, sinking slowly, while the
aircraft flies on. So a trail is not a line out of the tip but the tip's
own path through the air: straight in level flight, a curve in a turn and a
corkscrew in a roll. The air, not the world, is what it is laid in: the
path is the aircraft's attitude every frame and its airspeed along its
flight path, integrated, so a model held still in a showcase trails the
same as one flown through a game's world

Each frame the trails are laid back along that history and handed to the
shader as two polylines in the aircraft's current frame, `TRAIL_POINTS`
apiece at even distances along the air

## What the march tests each ray against before it starts

A straight tube round every part of the vapour that is long and thin: a
vortex, or a stretch of one, as much wider as it bends, and the cone. The
shader finds where a ray is in each, and marches only there. Everything
about a tube that the ray does not change is worked out here, once a
camera rather than once a pixel

The leading-edge vortex is thin at the apex and wide at the tip, so it has three tubes a side, each as wide as its own
stretch fogs, and a fourth as far past the edge as it still does. In the march it is as wide as it fogs at that very
station. One radius for all of it, once its wells were as deep as measured, had rays stepping through metres of clear air
round the apex, up to 90 steps a pixel there. Alone it is let fog at half the deficit that condenses: over the wing
and at the tips the rest of the field adds to it, and with none of that the fog's rear edge lost some of its haze

On an RTX 3050 Ti laptop at 1080p, slowed by its heat to 735 MHz, the tubes and the noise texture took a fighter's low
pass over the sea, burners lit, from 13.8 to 10.0 ms, and the spray with the camera in it from 4.6 to 2.2 ms

## The dials split four ways, the way the physics does

`VaporAirframe` is what the aircraft is: its wing's planform and its body,
in metres, in the frame the component sits in. It is fixed for a flight

`VaporFlight` is what it is doing: how fast and at what angle of attack.
Cheap to write every frame, and the reason the vapour comes and goes: lift,
and with it every vortex and every suction peak, follows from these

`VaporAir` is the day: the altitude, the temperature and the humidity. The
vapour is all in the humidity. A pull that leaves dry air clear fills humid
air with cloud

`VaporLook` is how it is lit and photographed. Vapour is white because it
scatters, not because it is given a colour, so what it looks like is the
sun's and the sky's light, scattered by droplets of a given size

## The pressure field round the aircraft, as four things the eye can tell apart

Each is a pressure deficit: how far below the free stream's the pressure is,
as a share of it. They are small perturbations of one flow and add. Where
their sum expands the air past its dew point there is cloud, and nowhere
else, so none of them is drawn to a shape: the shape is the isobar

- The tip vortices. A Scully vortex trailing each tip along the free stream,
  rolling inboard to π/4 of the span and sinking under its own downwash, its
  core spreading by turbulent diffusion until the well is too shallow
- The leading-edge vortices. Conical, from where the edge leaves the body,
  lifting off the wing with the angle of attack, and bursting where the
  breakdown has reached
- The wing's upper surface. The suction of the attached flow, compressible,
  and once it goes supersonic a rooftop ending in a shock, which ends the
  cloud in a hard edge. It reaches higher as the flow nears the speed of
  sound, as a transonic pocket does
- The cone. The fuselage as a slender body of revolution: its expansion over
  the shoulder, felt far out near Mach one, cut off by the shock behind it

Everything is in the airframe's canonical frame: x aft, y up, z out along
the right wing, metres from the component's origin. The field is symmetric
left to right, so z is folded and one evaluation draws both wings

## The wing as a table, station by station out along the span

Every station has its leading edge, its chord, the height of its mid-plane,
its thickness and how much of the lift it carries. A trapezoid is one way to
fill the table; six depth views of a model are another. Either way the
pressure field reads the same table, so any planform the views can see, a
cranked delta or a wing with a strake, flies the same physics

The stations run from the centreline to the tip. Inboard of where the wing
meets the body they hold the wing carried on through it, the theoretical
root, as lift is conventionally referred

## The lift, estimated or captured

By default the lift is that of the straight tapered wing fitted to the shape: DATCOM's slope and Polhamus's vortex lift. A
`.flight` file, which `flight-capture` works out from the whole model, has a better one, and `capturedLift` in flight-model
reads it as a table of lift over dynamic pressure, by Mach number and angle of attack. `lift` on `<WingVaporCapture>` and
`setLift` take it.

- It is for controls at rest and the automatic leading-edge flaps where the angle of attack puts them.
- Past the table's ends, the end's value.
- A file older than version 3 has only the total. How much of it is the leading-edge vortices' is then the estimate's share, how
  it is spread along the span is the shape's loading, from `.shape` or the page's own measurement, and the elevons are left out.

wing-vapor does not depend on flight-model: `LiftTable` is three arrays, and flight-model's `CapturedLift` has them.

## Where the lift is, solved

A `.flight` file of version 3 also says where along the span the solved flow lifts: 28 strips from the root to the tip, and the
rest of that side (a canard, a tailplane, the body). `capturedLift(…).spread` has them for each thing that lifts, and
`src/solved/SolvedLoading.ts` adds them up for the moment of flight:

- **Both wings alike**: the attached flow, the leading-edge flaps, the stick aft, the flaps, and the leading edges' vortices.
- **Opposed**: the stick to the side, the turning as it rolls, and the sideslip with what it does more of at an angle.

With the stick let go of they add up to the table's lift, at every Mach number and angle. Everything drawn follows from the sums:

- **The sheet** is each station's own, on each wing. The shape's texture holds the mean of the two wings in `x` as before, and in
  `y` what the left has over it, which the bias of the whole wing does not say.
- **The leading-edge vortices** are as strong as the solved suction makes them, and grow along the edge as it is gathered, not
  as a cone's would. No stretch may be more than a cone's, whose depth the whole edge has: more only dug a dark well at the root.
- **The tips' vortices** take what is bound where each wing carries the most, by `Γ = V (c c_l) / 2`. So a roll at no lift trails
  from both tips, which the total alone could not know.
- **A canard's or a tailplane's** take the rest of the lift. An aircraft with neither sheds nothing there: that rest is its body's.
- **The spray** takes each station's circulation as it is.

On the docs' fighter, hands off, this is close to the estimate: a tip's circulation of 620 m²/s against 590 at 12°. The controls
are where they part. Full stick aft at 12° takes a third of the lift away, as the elevons push the tail of the wing down, and
full stick to the side leaves the outboard of one wing with four times the other's.

**What it costs.** Next to nothing on the GPU: the same texture, read as often, two more multiplies a sample. One row of it is written again when the flight changed. On
the CPU `follow` and that row take 3 µs a frame and allocate nothing. A whole frame of the vapor takes 83 µs in Node with it and
65 without, as more of the vapor is there to be bounded. It was 80 both ways before the bounds' loops went without iterators.

**What it leaves out.** What a pitch rate adds. Leading-edge flaps moved by the flaps' lever. Past the stall the lift lost is taken
off the attached flow, evenly along the span. The strip at the root has no lift from slip, so there it is a step. Where the
vortices burst is still by the sweep.

## The spray a low pass lifts

What a low pass raises off the sea is the wake's doing, so it follows from the wing, not from the engines, which are left out.
`src/spray/SeaWash.ts` works it out once a frame:

1. The wing's loading is cut in 12 lines a side. Each trails a vortex as strong as the lift lost over its stretch, by
   Kutta and Joukowski, more on the side a roll or a slip loads. With a solved flow each station has its own lift, the
   elevons' included.
2. Each line leaves the trailing edge at its own height over the water, so in a bank the low wing does nearly all of it. No
   line is taken lower than 0.5 m: there it is in the waves.
3. The water lets no air through, as if a mirror image turned the other way below it. The two make a wind along the surface
   of `Γ h / (π (h² + y²))`, `h` high and `y` to the side. 48 strips of sea add up all 24.
4. Its friction velocity is 0.05 of that wind, a turbulent wall jet's. Over 0.35 m/s, where spume starts to tear off the open
   sea, White's saltation law gives the water driven along, and `liftPerMeter` what of it goes up.

So a fighter level at 1 g and 9 m lifts nothing, about 7 m/s of wind being needed, and the same one banked over with a tip 1.5 m off
the water draws a wall of it. A sea's surface is nothing like a bed of sand, and there is no measurement of an aircraft doing
this to hold it against.

**Estimates, chosen by eye**: `liftPerMeter`, `washSeconds` (how long the wake blows on one stretch), the drops' 150 µm, the
shares of the wind a puff leaves with, sideways and up (0.35 and 0.2), and how fast it slows. **Not estimates**: the wake's
strength, its height, the wind at the surface, how fast a drop falls (Schiller and Naumann) and the light a kilogram of drops stops
(`3 / (ρ d)`).

The puffs stay on the CPU, in doubles and in the world, and go to the GPU in the camera's view, as on a globe the world's
floats are half a metre apart. 3000 of them take about 1 ms a frame in Node, sorting included. They
are drawn with the vapor's light. There is no wash on the waves themselves, no lift from the ground effect, and no spray from the
engines' jets.

On a globe the sea is not level in y: `sea` is a plane in the world, read each frame. The docs' example lays it on the curve
under the aircraft: 11 km from its frame's middle the sea is 9 m lower, more than the pass is high.
