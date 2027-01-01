# How `flight-capture` works

`crates/flight-capture` works out how an aircraft flies from its 3D model, once, and writes that to a file of 64 kB.
`crates/flight-data` reads the file and says what the air pushes the aircraft with and turns it by, in Rust and in
WebAssembly. `readFlightData` of `@aeronautic/flight-model` reads it on a page.

## Why ahead of time

`measureShape` takes a third of a second on a page and needs the model there. A server that flies the same aircraft has no
model and no three.js. With no time to spare, the page also gives each surface a formula: a slope for its aspect ratio, a
downwash, a share for each control. Ahead of time there is time to solve for the flow round the shape itself.

## On the CPU

Nothing here needs a GPU. The slowest part is a dense system of equations for each Mach number, and the 16 of them take
about 3 s on 4 cores. The views that the shape is read from are drawn on the CPU too, 1024 pixels long, in a small part of
that. A server or CI without a GPU runs it.

## From the model to the flow

- **The shape.** The aircraft from above and from beside, as its nearest and furthest surfaces. The planform is cut into 28
  strips out to the tip, each with where its chords start and end, and at what height. A piece of the
  model that stands where a fin does is kept out of the planform: a fin that leans out would look like wing.
- **Every fin**, whichever way it goes: up, down, under a T-tail, across a tailplane, on a wing's tips. Cut level by level, a
  fin is what is thin across the aircraft, long along it, and has the air on both faces. A duct's wall has it on one. Straight
  edges are fitted through its cuts, so each is a trapezoid, by itself or a pair. Six are kept, the largest first. One that leans
  out by more than 60° is read as a tailplane instead.
- **What is over or under what.** A biplane's wings, or a tail or a canard that overlaps the wing from above, are told apart by the
  air between them, which is open to a side, ahead or behind. A flap's track, an engine's cowl or an intake's ramp
  reaches less than a fifth of the half span out from the body, and is not a wing: the fighter's ramps had lifted 2 % of it. The air between is left out of the volume, so a T-tail makes no waves of its height.
- **How the wing is built.** Each strip's middle line, halfway between its two skins, is fitted with a cubic over the chord: the
  angle that it stands at, which twist changes from strip to strip, and its curve. Points three times as far off as the usual are a
  pylon's and are dropped. Between the body's sides, where the skins are the body's, there is none. The solvers take it as a
  slope of the plate, slower and faster than sound, so an untwisted wing set at 3° flies as a flat one held at 3°. The curve lifts 0.85 of what the theory
  has it lift, as the air slowed by the skin fills some of it: that is fitted to the wing of RM A50A10, below. The angle is taken whole.
- **The moving parts.** As `findSurfaces` finds them, by what the rig says and then by their names, each with its own
  outline and throw. A model with none gets elevons, or ailerons and a tail that turns whole, and rudders.
- **Slower than sound**, to Mach 0.9: a vortex lattice, stretched by Prandtl and Glauert's rule. One half is solved, with its
  mirror image alike (angle, pitching, stick) or opposed (slip, rolling, yawing, pedals). The suction of the leading edges
  that `--sharpness` takes away comes back as the lift of vortices (Polhamus). Half of it by default, as AGARD-B's lost. Past 12°
  a sharp edge is sucked forward no harder: the flow has parted all along it.
- **Faster**, from Mach 1.2: Carlson and Middleton's grid (NASA TN D-2570) on the planform as it is seen, for the wing, its
  controls and its pitching. A wing's root pushes the body beside it too: the body lifts by slender-body theory's share, and only
  as far aft as the wing has started, where the plan alone gave it a flat plate's and AGARD-B 12 % too much. What is behind something else from above, a biplane's other wing or a tail under the body, is marched on
  a grid of its own, and turned by its own controls. What stands up scales by a fin's slope. Between the two the tables go smoothly from one to
  the other: neither theory holds there.
- **Drag.** Raymer's equivalent friction over the wetted area, and the waves of the volume: von Kármán's integral over the
  areas cut along the Mach cones, 12 ways round. `--inlet-area` is the air that goes through the aircraft. Behind a blunt tail the
  air does not turn in, so the wake carries on as wide as the base to the end of each cut. Ending there instead counted as the
  steepest tail there can be, and gave AGARD-B seven times its drag. The low pressure on the base itself is left out, as an engine
  fills it: up to 0.019 of AGARD-B's wing.
- **Leading-edge flaps** turn the nose of the wing into the wind. By thin aerofoil theory a flap of so much of the chord takes
  `down · acos(1 - 2 · share) / π` off the angle that the edge feels, so the suction, the vortices, the stall and the burst all
  come later, and the lift on the drooped nose pulls ahead. What they do is worked out half and all the way down and held as a
  line and a square through both, as the drag they save is not linear.
- **The body** turns broadside to the wind by itself (Munk) and pushes sideways ahead of where the flow leaves it (DATCOM).
- **A fin stands on that body**, which does two things for it. Its lift carries on over the body, so its panels go on down to the
  body's middle. And the wind across a round body is squeezed over its top, `1 + (r / z)²` as fast, so a fin on the centre line
  meets more slip, and more of a yaw rate. Without both an F-16 got a third of its side force and turned its nose out of
  the wind. Twin fins have the first only.
- **What is left deep in the stall** of the controls and the damping: a tailplane keeps half, starting to lose it at 40°, the
  ailerons 0.15, the rudder 0.05 and the fin's hold on the wind 0.1. These are fitted to the F-16. They were 0.3 for all, from where the wing stalls, which took
  most of the stick away at 30°, where the real one still has all of it.
- **Past the stall**, as in [flight-model.md](flight-model.md): Kirchhoff's flow, the vortices burst, then a flat plate. The
  vortices burst where Wentz and Kohlman's deltas did (NASA CR-98737, figure 7). The plate is pushed by `1.17 sin α / (0.44 +
  0.56 sin α)`, Kirchhoff's wake with the suction that is measured behind it (Hoerner), ahead of its middle by Rayleigh's
  `0.75 cos α / (4 + π sin α)` of its length until it is square to the wind.

A step in height between two strips lets air through that a real wing would not, and the lift then falls with every strip
added. So the edges of neighbouring strips are made to meet. A jet then lifts 2.98, 2.93 and 2.94 a radian with 16, 28 and
44 strips.

## What it has on or open

A state is the aircraft with its bay open, its gear down or a store on a pylon. Solving the flow again for each would take a
file each, and stores combine: four hardpoints and five stores already make over a thousand. So a state is measured as what it
adds to the clean aircraft, and what is on at once is summed. How the pieces disturb each other and the wing is not in it.

Only what sticks out of the clean aircraft counts, piece by piece, and what a piece ahead hides is not counted twice. By name
and by shape, over the area seen from ahead:

| piece                                  | drag                                                                                    |
| -------------------------------------- | --------------------------------------------------------------------------------------- |
| a wheel                                | 0.25, Raymer's                                                                          |
| a strut, a leg, a brace                | 0.30, Raymer's                                                                          |
| anything else that is short            | 1.2, as Raymer's fork and fittings are 1.0 to 1.4                                       |
| 3 times as long as it is wide, or more | the friction of its own skin with Hoerner's form factor, and 1.3 for what it hangs from |
| a hole, over its opening               | 0.02 up to 8 times as long as deep, 0.05 from 14 times                                  |

The first three are 1.2 times that for the clutter, Raymer's too, and up to 1.5 times past Mach 1. A long piece makes waves past
Mach 0.85, twice those of Sears and Haack's body. NASA's cavity tests ([a report of them](https://ntrs.nasa.gov/citations/19940019991))
say where a hole goes from the air jumping over it to diving in, but its two drags, the 1.3 and the twice are guesses.

The capture cannot see what a piece weighs, so `states.json` may say it: `"massKilograms": 230`. It weighs at the middle of its skin.
What is on moves the middle of the mass and adds to what it takes to turn the aircraft, by the parallel axes. It
needs no table and costs a step nothing that can be measured. A store's own inertia about its middle, and the products of inertia
of an uneven load, are left out.

Each piece is also a plate across the wind, by Helmbold's slope, which turns the aircraft from where it hangs.

The docs' fighter's gear comes to 1.03 m², 0.014 of its wing's area, where 0.02 was assumed before. A gear is measured whenever a
clip with "gear" in its name is played: the other end of the clip is the gear down.

## What it was held against

The tests hold it to theory that is exact or widely used:

| case                                       | got          | theory         |
| ------------------------------------------ | ------------ | -------------- |
| round wing, lift a radian                  | 1.82         | 1.79           |
| Warren 12 wing                             | 2.80         | 2.74           |
| delta, 70° at Mach 1.5                     | 1.97         | 1.98           |
| delta, 60° at Mach 1.6                     | 2.62         | 2.67           |
| delta, 45° at Mach 3                       | 1.41         | 1.41           |
| deltas of aspect ratio 1 to 2, vortex lift | 3.23 to 3.27 | 3.2 (Polhamus) |
| Sears and Haack's body, waves              | within 3 %   | 9π/2 (A / l)²  |

And the docs' fighter beside `buildAircraft(measureShape(…))` of the same model:

| number                          | measured on the page | captured |
| ------------------------------- | -------------------- | -------- |
| lift a radian, Mach 0.4         | 3.06                 | 3.07     |
| lift a radian, Mach 0.9         | 3.42                 | 3.65     |
| lift a radian, Mach 2           | 2.35                 | 2.60     |
| drag with no lift, Mach 0.4     | 0.0099               | 0.0098   |
| drag with no lift, Mach 1.2     | 0.0510               | 0.0371   |
| drag with no lift, Mach 2       | 0.0451               | 0.0292   |
| damping of a roll, Mach 0.4     | -0.37                | -0.23    |
| damping of a pitching, Mach 0.4 | -0.69                | -1.65    |

The damping differs the most. Strips each on their own do not feel each other's wake, which costs a roll much of its
damping, and they leave out the part that the wing's own curved path adds to a pitching.

### Against wind tunnels

Two aircraft are built in `tests/wind_tunnel.rs` from their published dimensions, captured with the defaults, and held to what was
measured. The numbers were read off graphs for the first and out of tables for the second.

**AGARD-B**, the model that tunnels are checked with: a 60° delta on a body with a blunt base.

| Mach, angle | lift, measured | captured | drag, measured | captured |
| ----------- | -------------- | -------- | -------------- | -------- |
| 0.3, 5°     | 0.226          | 0.233    | 0.024          | 0.031    |
| 0.3, 10°    | 0.479          | 0.479    | 0.082          | 0.078    |
| 0.3, 15°    | 0.71           | 0.71     | 0.180          | 0.172    |
| 0.9, 10°    | 0.594          | 0.557    | 0.107          | 0.090    |
| 0.9, 15°    | 0.80           | 0.82     | 0.219          | 0.200    |
| 1.62, 0°    |                |          | 0.026 to 0.050 | 0.031    |
| 1.4, 5°     | 0.23           | 0.247    |                |          |
| 1.62, 5°    | 0.21           | 0.221    |                |          |
| 2, 5°       | 0.19           | 0.185    |                |          |
| 2.41, 5°    | 0.165          | 0.161    |                |          |

It balances within 3 % of the chord slower than sound, and up to a twelfth of it too far aft faster. The sharpness of 0.5 and the 12°
were set on this model and on the next one, so these two say how well one number fits, and not how well it was guessed. Sources: the
[AEDC and Texas tunnels](https://link.springer.com/content/pdf/10.1186/s42774-025-00213-8.pdf),
[NACA TN 3300](https://ntrs.nasa.gov/citations/19930084038) and, for Mach 1.4 and 2,
[JAXA-RR-06-046](https://jaxa.repo.nii.ac.jp/records/2185).

**A swept wing, cambered and twisted**, in `tests/cambered.rs`, against [NACA RM A50A10](https://ntrs.nasa.gov/citations/19930086123):
45° of sweep, an aspect ratio of 6, NACA's 64A810 across the sweep and 10° of twist. Level, where only the two are felt:

| number               | measured | captured |
| -------------------- | -------- | -------- |
| lift                 | 0.02     | 0.033    |
| turn, over the chord | -0.015   | -0.02    |
| drag                 | 0.0145   | 0.011    |

Before, all of them but the drag were 0. Its lift by the angle is 0.069 a degree, where 0.059 was measured, as it was before camber:
a wing this slender loses lift to its skin's slowed air, which is not in it.

**The F-16**, plainly shaped, with NACA 64A204 sections and 3° of twist, nose down at the tip, against [NASA TP-1538](https://ntrs.nasa.gov/citations/19800005879), its leading-edge flaps up to
45° and down past that:

| Angle | lift, measured | captured | drag, measured | captured |
| ----- | -------------- | -------- | -------------- | -------- |
| 5°    | 0.43           | 0.33     | 0.041          | 0.035    |
| 10°   | 0.76           | 0.66     | 0.125          | 0.094    |
| 20°   | 1.28           | 1.21     | 0.440          | 0.381    |
| 30°   | 1.65           | 1.73     | 0.920          | 0.999    |
| 40°   | 1.71           | 1.60     | 1.390          | 1.355    |
| 60°   | 1.20           | 1.15     | 1.860          | 2.002    |
| 90°   | 0.09           | 0.00     | 2.140          | 2.040    |

Of the lift missing up to 20°, 0.1 is there level, and is not told. It was put down to the camber until that was captured:
the camber lifts, and the twist takes it back, to 0.005 in all. The 3° is what is commonly said of the F-16 and has no
source here, so it may be that, or the body and the strakes, which are plainer than the real ones. The drag missing up to 20°
goes with that lift. Before the plate was Kirchhoff's it held 1.03 at 30° and
0.98 at 40°, a third less than the aircraft. It balances within 5 % of the chord up to 30°, and between 40° and 70° it noses down
more than the aircraft, whose strakes' vortices are ahead of what a plate has.

**The same F-16 to the side**, a turn over its span. Its inlet and its ventral fins are on it:

| Angle, slip | side force, measured | captured | into the wind, measured | captured | roll, measured | captured |
| ----------- | -------------------- | -------- | ----------------------- | -------- | -------------- | -------- |
| 0°, 10°     | 0.216                | 0.235    | 0.043                   | 0.042    | 0.016          | 0.016    |
| 0°, 30°     | 0.643                | 0.781    | 0.107                   | 0.114    | 0.023          | 0.027    |
| 10°, 10°    | 0.215                | 0.242    | 0.043                   | 0.047    | 0.028          | 0.033    |
| 10°, 30°    | 0.618                | 0.797    | 0.093                   | 0.128    | 0.050          | 0.057    |
| 20°, 10°    | 0.173                | 0.199    | 0.030                   | 0.035    | 0.044          | 0.046    |
| 20°, 30°    | 0.570                | 0.677    | 0.067                   | 0.091    | 0.088          | 0.091    |
| 25°, 10°    | 0.169                | 0.153    | 0.026                   | 0.018    | 0.040          | 0.044    |
| 25°, 30°    | 0.503                | 0.544    | 0.055                   | 0.043    | 0.088          | 0.103    |
| 30°, 10°    | 0.135                | 0.104    | 0.034                   | -0.001   | 0.025          | 0.034    |
| 30°, 30°    | 0.419                | 0.404    | 0.037                   | -0.011   | 0.100          | 0.099    |
| 40°, 10°    | 0.108                | 0.057    | -0.044                  | -0.017   | 0.015          | 0.022    |
| 40°, 30°    | 0.224                | 0.268    | 0.020                   | -0.057   | 0.082          | 0.065    |
| 60°, 30°    |                      |          |                         |          | 0.061          | 0.063    |

**And how it damps and answers**, rates over the span or the chord in twice the speed. The stick is 25° of tail:

| Angle | pitching, measured | captured | roll, measured | captured | yaw, measured | captured | stick aft, measured | captured |
| ----- | ------------------ | -------- | -------------- | -------- | ------------- | -------- | ------------------- | -------- |
| 0°    | -5.50              | -4.91    | -0.35          | -0.29    | -0.41         | -0.49    | 0.20                | 0.22     |
| 10°   | -6.00              | -4.91    | -0.41          | -0.29    | -0.37         | -0.51    | 0.23                | 0.22     |
| 20°   | -5.70              | -4.91    | -0.33          | -0.29    | -0.55         | -0.53    | 0.25                | 0.22     |
| 30°   | -6.20              | -4.91    | -0.23          | -0.22    | -0.60         | -0.52    | 0.25                | 0.22     |
| 40°   | -6.60              | -4.91    | -0.12          | -0.12    | -1.02         | -0.34    | 0.23                | 0.22     |
| 50°   | -5.50              | -3.70    | -0.10          | -0.05    | -0.54         | -0.04    | 0.16                | 0.17     |

The tables say that slip is as good as linear in its sine to 30°, and that the lift falls with the square of its cosine, both
as the readers have it. So a table by slip would cost memory and time in every step for little. Only the roll levels off, to a half
at 30°: the readers divide it by `1 + 3.3 sin² β` up to 15° of angle of attack, and by less and less up to 30°. From there parted
air rolls it, which grows with the slip. A plate that is parted is pushed hardest 0.025 of its span to the side the wind comes from, and
the fin loses the wind behind it, or the F-16 rolled half as hard at 30° and turned into the wind twice as hard at 20°. Both were
fitted to this table. From 30° up the turn is within 0.05 to 0.08, which is as much as it is: its sign is not to be relied on.

**Other layouts** are in `tests/layouts.rs`: a T-tail, a V-tail, three fins, ventral fins, winglets, a canard with a tail, and what
overlaps from above. A biplane a chord apart is held to Prandtl's 0.485 of shared downwash and a vortex each, and lifts within 5 % of it. At
Mach 2, a wing over the first adds Ackeret's lift, less its tips', within 8 %. The others are only checked to find each part, and to answer the right way beside a plainer aircraft.

## What it leaves out

- **The waves' drag is calibrated.** The areas' slopes are taken as 12 harmonics. With more, the steps of a model count as
  waves and the drag grows without end: 48 give two and a half times as much. 12 puts the fighter where the page's model has it.
- **Faster than sound no surface feels one over it.** That is exact while the Mach cone of each passes behind the other, a chord
  shorter than `√(M² - 1)` times the air between. Closer or slower, a biplane's wings would send each other their shocks.
- **The vapor's file has one second surface.** With a canard and a tailplane it is the canard: see
  [shape-capture.md](shape-capture.md).
- **Between Mach 0.9 and 1.2** it is a curve from one theory to the other.
- **Stall is an estimate** of where, from the sweep and the sections. Leading-edge flaps move it by theory, not by a test. A strake
  is part of the planform, and holds up no more than that.
- **Slip is linear**, but for the body's crossflow and the roll, and so are the controls. It is checked to 30° aside. A steep angle
  and a wide slip together are held to 25° of angle; past that the roll is to two thirds and the turn is a guess. How slip noses it
  down, up to 0.08 of the chord at 30°, is left out.
- **A body lifts nothing level.** Camber and twist are the wing's and the tail's. A drooped nose or a lifting body adds none. The page's
  `measureShape` leaves out the wing's too.
- **Leading-edge flaps follow the angle and the flaps** as `leadingEdgeFlaps` of `@aeronautic/controls` moves them by default.
  Rust can set them by hand.
- **Loads on or open weigh what they are said to**, and nothing by default. They do not change where the wing stalls. A piece is known as a wheel or a strut only by
  its name.
- **Another centre of mass** than the captured one moves the moments, and leaves the damping as it was.

## The lift, for the vapor

`capturedLift` turns the up and aft channels at rest into lift across the wind, with the leading-edge flaps where the angle of
attack puts them, for `@aeronautic/wing-vapor` to draw its vortices as strong as. See
[wing-vapor's notes](wing-vapor.md#the-lift-estimated-or-captured).

It also gives where that lift is. Both solvers work it out panel by panel, so each strip's share only has to be summed: for a
radian of angle of attack, the leading-edge flaps, the stick aft, the flaps, the stick to the side, a roll rate, a slip, a slip at
an angle, and the leading edges' suction turned to vortices. The stick to the side, the roll rate and both slips do the opposite on the other wing. What lifts
on no strip of the wing, a canard, a tailplane or the body, is a number of its own beside them.

- The strips add up to the channels they come from. `attached` in the page's reader is what is left for the first of them once the
  vortices and the flaps are taken off, so that they add up to the lift with its stall and its burst.
- The suction of neighbouring strips jumps where the leading edge has a kink, and is evened out between them, losing none.
- Between the two theories they are mixed as the channels are.
- The pushes and turns do not read them: a file flies the same with them or without.

## The volume and the lift along it, for the boom

A sonic boom is worked out on the page, by `@aeronautic/engine-sound`, from the areas cut along the Mach cones: the ones the
waves' drag is worked out from, but for one direction instead of their mean. `src/boom.rs` keeps them at Mach 1.2, 1.6, 2.2
and 3, for the sound that leaves at 0, 45, 90, 135 and 180 degrees from straight down, at 61 places each. Both sides are
alike. Each place is the mean of the 4 stations round it, 30 cm on the fighter.

Beside each is how much of the lift is ahead of each place, from the same grid that gives the supersonic tables, each box at
the height the wing has there. It takes no account of what trims the aircraft.

The air that goes through the engines is taken off over a length, `2 (1 + β) √area`: taken off at one place it made a
dent in the areas that was heard as a shock, as an oblique cut meets an inlet's near lip before its far one. The waves' drag
still takes it off at once, to stay as it was calibrated.

## What the wind makes noise on

`src/airflow.rs` lists it for `@aeronautic/engine-sound`, which works out the noise. It takes what the other steps have found:

- **The wing and what is behind or ahead of it**: areas and mean chords of the sections seen from above, the longest of each strip
  being the wing's, out from where the body ends. The fins are the fins', with their lean. One that is under 0.2 m² is an aerial.
- **The flaps**: the parts of that kind that move, added up, with their mean throw. None is found on the docs' fighter.
- **The gear**: the pieces named for a wheel or a tyre. Seen from the ground up, over a fifth of their height, two wheels side by
  side are apart even when they are one mesh. The rim is another piece than its tyre, and is dropped by being at the same place.
  Wheels within two diameters are of one leg, whose length is from the axle up to the highest visible point of what is nearest to
  it. A hidden point is in its well.
- **What a state opens**: the gaps in the skin that the drag of a hole is worked out from (`gaps`), but joined up into openings, as the noise
  goes by the length along the wind of each. Under 0.05 m² it is a gap in the panels.

Checked against the fighter's own nodes: tyres of 0.55 and 0.58 m, and bay doors 6.15 m long by twice 0.45 m, for an opening of 5.97
by 0.89.

## The drag, for the contrails, and the lift, for the shake

`capturedDrag` adds the drag along the wind to it, from the same entries (`restingAir`). `@aeronautic/contrails` looks up the drag
of the angle that carries the weight, and the camera's shake takes the slope of the lift. The controls are at rest: holding
the docs' fighter in trim about the model's origin takes elevons that add 15 to 25 % to its drag at Mach 0.85 and up to 3 g. That share
depends on where the mass is, which an app can move and these tables cannot, so it is left out. So are the gear and the stores.

## The file

Little endian. Areas and volumes, not coefficients: each number times the dynamic pressure is a push in newtons, or a turn in
newton metres. Those for a turn rate are for each radian a metre flown. The axes are the aircraft's own: x right, y up, z aft,
and the turns right-handed about them, nose up, nose left and right wing up.

| byte | what                                                                                                                                        |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | `AFLT`                                                                                                                                      |
| 4    | version, 3, 32 bits                                                                                                                         |
| 8    | how many Mach numbers, angles and additions, 16 bits each: 16, 45 and any                                                                   |
| 14   | 17 floats: `Reference`, in its order                                                                                                        |
| 82   | the Mach numbers, then the angles in radians, floats that grow                                                                              |
| then | 33 floats: the greatest of each channel                                                                                                     |
| then | a table for each `Channel`: a 16-bit share of its greatest, every angle of a Mach                                                           |
| then | each `Addition`: 16 bits of its name's length, the name in UTF-8, 11 floats of where it pulls and pushes, then its drag at each Mach number |
| then | sections, to the end of the file: 4 letters, 32 bits of how many bytes follow, and those                                                    |

A reader skips a section it does not know, so a new one needs no new version, and takes one that is missing as not captured. One
that runs past the end is a damaged file. The
section `LIFT` says where along the wing it lifts:

| what                                                                                                                       |
| -------------------------------------------------------------------------------------------------------------------------- |
| how many strips and how many things that lift, 16 bits each: 28 and 9                                                      |
| floats: where each strip starts and the last ends, then how much of a control's is left at each angle                      |
| floats: the greatest of the vortices' lift, then of each thing that lifts, in the order of `Lifting`                       |
| 16-bit shares of the first: the vortices' lift, every angle of a Mach number                                               |
| 16-bit shares of each of the others: for each Mach number, one wing's strips from the root out, then the rest of that side |

It takes 10 kB of the fighter's 64.

`MASS` is there if anything was said to weigh something: 4 floats for each addition, in their order, the mass in kilograms and where it
is, right, up and aft.

`BOOM` has three 16-bit counts (Mach numbers, directions and
places), the Mach numbers and the directions as floats, then for each direction of each Mach number its length as a float
and two curves, the areas and the lift's shares. A curve is its greatest as a float, then a 16-bit share of it for each place.
It takes 5.1 kB.

`FLOW` says what the wind makes noise on, 16 bytes each, to its end: 16 bits of what it is, 16 bits of what it comes with (0 for
always, else one more than the addition's place), and three floats, 0 where it has fewer:

| what it is | floats                                             |
| ---------- | -------------------------------------------------- |
| 0, surface | area, chord, lean in radians: 0 lying, π/2 upright |
| 1, flaps   | area, chord, how far down in radians               |
| 2, wheels  | how many on the leg, diameter                      |
| 3, leg     | how much of it is out, its wheels' diameter        |
| 4, opening | length along the wind, width, depth                |

A change of layout raises the version. Both readers still read version 2, which has no sections, and version 1, which has no
leading-edge flaps and no additions either: its counts are two, its floats 16 and 27. Both fly as they did. They refuse any other. The Rust reader has no dependency and only adds,
multiplies and divides, so a server and a page in WebAssembly get the same bits. The page's reader works in doubles, and
the same case is in both sets of tests to a newton.

The docs' fighter, as the tests fly it:

```sh
cargo run --release --bin flight-capture -- apps/docs/public/fighter.glb \
  --play ANIM_Gear_Retract=1 --without 'PYLON_*' --without 'CKPT_*' \
  --inlet-area 0.53 --inlet-at -2 --states states.json \
  --output packages/flight-model/test/fixtures/fighter.flight
```

With this in `states.json`:

```json
[
  { "name": "bay open", "play": { "ANIM_Bay_Open": 1 } },
  { "name": "gun out", "play": { "ANIM_Gun_Deploy": 1 } }
]
```
