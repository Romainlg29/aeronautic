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
off longer. A fit to the classic delta-wing data, Wentz and Kohlman's among
them: about 30 degrees at the trailing edge for a 70 degree delta, 10 for a
55, and fifteen more to reach the apex.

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

A hash rather than a texture, so the package carries no assets, and value
noise because it is eight hashes and a few mixes: the march samples it tens
of times a fragment, and nothing about a patch of moist air needs better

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
