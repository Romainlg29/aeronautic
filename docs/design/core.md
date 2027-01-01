# How `@aeronautic/core` works

The reasons and the physics behind the code, moved out of its comments. Each section is named where the code points to it.

## One aircraft's flight, shared by everything drawn from it

The afterburner, the wing vapour, the control surfaces and whatever comes
next all want the same handful of numbers: how fast, at what angle, how
hard it pulls, how high, and the air it is in. `Flight` holds them once, in
one flat object whose identity never changes, so reading it in a frame
costs a property access and allocates nothing

It is written in two ways, which mix freely: by hand, from a flight model,
with `set`; or by watching an object move, with `track`, which works out
the airspeed, the angles, the load factor and the rates from its world
transform frame by frame. Either way the air and everything that follows
from it (Mach, dynamic pressure, density) is worked out at once, the
atmosphere only when the altitude or the day changes

## Tracking an object

Work the flight out from how an object moved since the last call: the
airspeed and the angles from its velocity in its own frame, the load
factor from its acceleration and gravity, the rates from how it turned,
and the altitude from its height if `seaLevelY` is given.

Call it once a frame. The first call, and one after a long gap, only
starts watching. What it cannot see, the throttle, the controls and the
day, keeps whatever was written.

## The air everything flies through, and the water it carries

The International Standard Atmosphere for the pressure and the temperature,
to 86 km and isothermal above, and the moist air on top of it: how much
vapour the air holds, and how much it could. Every package reads its air
from here, so an aircraft's afterburner and its wing vapour fly through the
same day

## A colour from its chromaticity

A light's colour is a point of the CIE 1931 chromaticity diagram: a hot
body's on the Planckian locus, a spectral line's near the spectral locus.
From the point and a luminance of one candela per square metre the colour
follows in linear sRGB, so a light's colour times its intensity in candela
is its light in the scene's units

## Development warnings

Said once each, and only outside a production build: bundlers replace
`process.env.NODE_ENV`, and where nothing does, the check is skipped

## How bright the scene's numbers are

The lights are worked out in photometric units: candela, lux, and
candela per square metre on the way to the eye. The scene's own units are
whatever its renderer's are, so one dial ties them: `exposure`, the scene's
value for one cd/m². A camera's exposure value says the same thing: at
EV100, the luminance that just fills the sensor is 1.2 · 2^EV100 cd/m²
(ISO 12232's saturation-based speed, 78 / (S q) at S = 100 with a lens's
q = 0.65, as Lagarde and de Rousiers take it), which is drawn as one

## The glare round a light: the eye's own scatter

A point of light is not seen as a point. The eye's media scatter some of
it, and the further from the light, the less: the CIE's general disability
glare equation (CIE 146:2002, from Vos and van den Berg) gives how much,
as the luminance a veil at an angle θ from the light adds per lux the
light casts at the eye,

L / E = 10/θ³ + (5/θ² + 0.1 p/θ) (1 + (A/62.5)⁴) + 0.0025 p (sr⁻¹),

for θ in degrees from 0.1° to 100°, A the observer's age and p their
eyes' pigmentation. What it does not scatter stays within 0.1° of the
light, and is drawn there, a disc as bright as it must be to carry it.
That is the glare a light really has, from its real illuminance at the
eye: a light of a few candela is a speck, a landing light head on is a
veil over the whole view

## The lights as the eye sees them

Each light's glare is a quad laid on the screen on the CPU, as far round
it as its veil is worth drawing, with the eye's spread worked out for each
pixel from its angle off the light. A light hidden by the airframe or the
ground has none: the scene's depth at the light says so

## The air between a light and the eye

Light is lost on its way through the air to the molecules, which scatter
blue far more than red (Rayleigh, as λ⁻⁴), and to the haze's aerosol,
which scatters nearly alike (as λ^-1.3, Ångström's exponent for
continental haze). Together they set the day's visibility: Koschmieder's
meteorological range, the distance at which a black target's contrast
falls to 2 %, is 3.912 over the extinction at 550 nm. So the aerosol is
what is left of that once the molecules' share is taken out, and a light
far off is both dimmer and redder

Three wavelengths stand for the display's red, green and blue: 680, 550
and 440 nm, as Bruneton's atmosphere has them

## The flight, for React

Performance first: the flight is a mutable store, and nothing here makes
React render per frame unless asked to. Effects read it where they draw,
for nothing; `useFlightFrame` reads it in a frame callback, for nothing;
`useFlight` is for the UI, and renders only when what it selects changes,
at most `maximumHertz` times a second

## One look for every effect

Every package is used the same way, and as earthkit is, so knowing one is
knowing all.

**Settings are flat.** A component's props and its class's options are the same
names at one level. They were grouped once (`air`, `look`, `airframe`), which
made an app remember which group a dial is in, and made an inline object a new
one each render. The class still works from the groups: `takeSettings` takes each
one's keys out of the flat settings, the rest at their defaults, so the physics
did not move.

**`setSettings` replaces.** React's props are the whole truth of a render, so
a prop taken away has to go back to its default. A setter that merges cannot say
that, and two setters is one to choose wrongly. `settings` is kept as given,
which makes changing one a spread.

**A hook per component.** `createEffectStore` makes a provider and a hook for the
class a component wraps. With no selector the hook gives the class; with one it
gives a piece of its `state`, one of its actions, or the class as `instance`,
and renders only when that changes. The actions are made once for each instance,
so selecting one never renders.

**Parts are children**, named after their parent, so an import list reads as a
sentence and two packages never fight for `Engine`. A part takes a group's
props, so it is placed as anything else is, and `target` for a node of a loaded
model. Without children a parent draws its `…Defaults`, exported so that an app
can keep them beside its own.

**What is read once says so.** Such a prop starts with `initial`, and in
development a change to it warns, with the `key` that would apply it.

## When a frame callback runs, on React Three Fiber 9 and 10

The two read the same number the opposite way: 9 runs the lowest first, 10
the highest. Here it always means what it means on 9, on both

## The throttle's travel, and how much reheat it lights

A flight's throttle runs from 0 at idle to 1 at military power, the most
the dry engine makes; past that detent is reheat, full at the end of the
travel. The afterburner draws the burner from it and the contrails burn
its fuel, so both read it through these: one burner, lit the same

## Reading the scene once

What every effect reads of the scene it is drawn into: how deep the opaque
scene is, and the fog it is drawn in

Each `viewportDepthTexture()` is a node of its own, and each copies the
whole depth buffer once a render, however many others already have. Every
effect reads this one instead, so a frame copies its depth once, whatever
is drawn in it

## In a headset

A headset draws both eyes in one render, from an `ArrayCamera`. What reads the
scene's depth cannot there. The copy is made in the middle of the frame, and
in a simulated session on three 0.187:

- with WebGL's multiview the copy fails (`glBlitFramebuffer: Attempt to read
  from a multi-view framebuffer`), and the smoke shows through everything;
- with WebGPU and `antialias` the copy is invalid, and the whole frame is
  black.

On a headset's own chip, which draws in tiles, a copy also stops the frame to
write the tiles out. None of this has been run on a real one.

So in a headset, and only there, `wallViewZ` answers the far plane without
touching the depth, and `testHeadsetDepth` turns the material's depth test on
just before the draw. What is lost is the soft edge where a puff meets a
surface. On a page nothing changes: the same depth, the same fade. Three
builds a shader for each kind of camera, so `wallViewZ` asks which it is when
the shader is built and costs nothing. A `backdrop`, whose depth is a pass's
own, is read everywhere.

The glare is laid on the screen by the CPU, for one camera. In a headset its
corners go back to rays from the first eye, out to the light's own depth, and
each eye projects them: it sits on the light in both, and the depth test
hides it.

The contrails, the missiles' smoke, the flares and the lights' glare do this.
The other effects still copy the depth.

With `reversedDepthBuffer`, three 0.187 on WebGL uses the headset's own
projections without reversing them, so far things are drawn over near ones,
solid ones too. An app has to reverse each eye's projection itself, or leave
`reversedDepthBuffer` off in a headset.

## The volume pass

Draw raymarched volumes at a lower resolution than the scene, and composite
them.

The opaque scene is drawn first at full resolution, then the volumes alone
into a smaller target, reading the scene's depth to stop at what is in front
of them and its colour to see through. Every volume of the aeronautic
effects blends premultiplied, so any number of them share the one target
and come out as they would have over the scene. They are brought back up
with a depth-aware upsample: each pixel takes its volume only from the
nearby texels whose scene sits at its own depth, so a canopy or a nozzle in
front of a flame keeps its edge rather than wearing a fringe of fire.

Hand the result to the effects' components as `pass`, or put their meshes in
`pass.scene` and build them with `backdrop: pass.backdrop`, and use
`pass.output` as the render pipeline's output.

### In a pipeline of someone else's

`createVolumeLayer` is the same composite without the scene pass, for a
pipeline that has its own: earthkit's, whose clouds and rain are steps of it.
The effects are built before that pipeline is, and it builds its output again
whenever a step comes or goes. So the layer's `backdrop` is two texture nodes
made at once, on placeholders, whose `value` `composite` points at the frame it
is given. A node swapped for another would compile every effect again; a
texture swapped in a node only binds again.

The frame is given as a texture, and not as any node, so that whoever builds
it can free it: earthkit frees what a build made once nothing shows it.

## The camera's shake

`CameraShake` works out how hard the air shakes the airframe, in m/s², and
lets the camera follow it on a damped spring. So a dial is something that can be
looked up, and one aircraft shakes unlike another.

**Gusts.** A vertical gust w at airspeed V changes the angle of attack by w/V,
so the load by ½ρV a w over the wing's loading, with a lift slope a of 4 a
radian. The gusts are Dryden's, with MIL-F-8785C's scales as
[the Aerospace Blockset lists them](https://www.mathworks.com/help/aeroblks/drydenwindturbulencemodelcontinuous.html):
the height below 1,000 ft, 1,750 ft above 2,000. Here the scale is the height up
to 1,750 ft, with no blend between. Low down the root mean square is a tenth of
the wind at 20 ft, given as 15, 30 and 45 knots for light, moderate and severe:
0.8, 1.5 and 2.3 m/s. The spectrum used is Dryden's first-order one on every
axis, where the vertical has a second pole. The height is the flight's altitude
above the sea, all it knows of the ground. A flight that the flight model writes
has the gusts that the aircraft is in, and those shake the camera instead.

**The wing.** Without a file, the lift slope of 4 and a loading of 400 kg/m².
With `lift`, from a `.flight` file, the slope is the table's at the flight's Mach
number and angle of attack, over `massKilograms`, and the most lift is the
table's too. It is taken over 2° either side, as the table is straight between
its angles and its slope would step. Near the stall it falls to nothing and then
turns over, so a stalled wing hardly feels a gust, and the buffet is what is
left. The docs' fighter at 20 t is loaded at 274 kg/m² and lifts 3 to 3.6 a
radian: 0.187 g for the default's 0.142 at 300 m/s and 500 m, 0.069 for 0.062 at
130 m/s. The buffet's onset is not in the file: it has where the wing stalls,
which is well past where it starts to shake.

How hard the air shakes is worked out once a frame, and only the noise and the
spring go at 240 Hz. A frame takes 2 µs, with the file or without.

**Buffet.** From NASA's flights of an F-104
([TN D-6943](https://ntrs.nasa.gov/citations/19720022354)): the buffet's root
mean square stayed under 6 % of the steady normal acceleration, most of its
power was between 9 and 22 Hz, and the first wing bending was at 9.66 Hz. How it
grows from its onset is from an F-5A at Mach 0.75
([NASA, 1974](https://ntrs.nasa.gov/citations/19750004862)), where separation
began at 3.7° and had the whole wing by 11.5°: 7.8° from start to full. The
onset itself, 10°, is an estimate for a fighter with its manoeuvring flaps out,
and does not move with Mach number, as a real one does. The load is held to what
a lift coefficient of 1.6 could make, so a parked aircraft never buffets.

**The mount.** A seated body on a rigid seat without a backrest fits a single
mass on a spring at 4.9 Hz, damped at 0.44
([Toward and Griffin, 2010](https://www.jniosh.johas.go.jp/en/indu_hel/doc/IH_48_5_654.pdf),
median of their subjects). That is the body's mass on the seat, taken here for
the head's. Vertical vibration also nods the head: Paddan and Griffin find
fore-and-aft, vertical and pitch its main motions. The nod is the offset over
`leverMeters`, 0.3 m, which is an estimate, as are the lateral shares (a quarter
of the gust, half of the buffet), the buffet's damping (0.1), the lift slope and
the highest lift coefficient.

**Left out.** Engine vibration: an offset falls as the square of the frequency,
so what shakes a panel at 100 Hz moves a head by microns. The steady load
factor, which would hang the camera centimetres low through a turn.

**The same at any frame rate.** The noise and the spring go in fixed steps of
1/240 s, and the camera is drawn between the last two. A noise drawn once a
frame would shake a 144 Hz screen differently from a 60 Hz one. Both noises use
their exact update, so their variance does not depend on the step either.

**Never accumulated.** A shake added to a camera that controls then read makes
it drift. So `apply` keeps where the camera was, and `restore` gives it back
exactly, unless something else has moved it. React Three Fiber 10 has a phase
after the render to do that in; 9 has not, so there it is the next frame's first
callback, and an event between the two reads a camera some millimetres off.

## One clock

Every effect keeps its own time from `performance.now()`, once a frame, with a
`timeScale` of its own. A game that pauses would have to set it on each of
them. `effectClock` is one object on the module that every `EffectTimer`
multiplies by, and `<EffectClock>` writes it. It is not a React context: an
effect built without React must obey the same pause, and there is one time on a
page however many canvases it has.

The React components that are handed the frame's length instead, the flight
model, the airframe and the camera's shake, scale it by the same clock. Their
classes' `update` does not: whoever calls it chose the length.

## A speed from stepped physics

Physics steps at its own rate, 50 or 60 Hz, and many apps draw the aircraft
where the last step left it. On a 144 Hz screen it then stands still for one or
two frames and leaps in the next, and a difference between two frames reads 0,
then 2.4 times its speed. Engine sound heard that as a pitch jumping by octaves,
and tires as a wheel stopping and touching down again every frame.

`SteadyVelocity` fits a line through the positions of the last 0.2 s by least
squares and takes its slope. It is exact for a steady motion, is within 2 % at
144 Hz over 60 Hz, and 5 % at worst, for 60 Hz over 50 Hz where the two beat. It
trails an acceleration by 0.1 s. `Flight.track` reads the airspeed from it.

A jump faster than its limit is a cut or a moved origin: it starts again from
there, and keeps the speed it had until it can tell.

## Which effect is in front

Each effect sorts its own puffs, but is one draw, and three sorts draws by the
middle of the geometry's bounding sphere. An effect's geometry is rewritten in
view space or lives in a texture, so that sphere said nothing, and a missile's
trail was drawn over an explosion in front of it.

`sortFrom` puts the sphere's middle where the effect is, and all of them share
one `renderOrder`, so three sorts them. It reads the sphere before
`onBeforeRender` runs, so the order is a frame old.

`SeenMiddle` weighs each puff by how big it looks: the near end of a long trail
covers more than its far end does. This sorts whole effects, not their puffs:
two that run through each other, a trail passing in front of an explosion and
then behind it, are still drawn one over the other. Sorting every puff of every
effect together would take one material and one draw for all of them.

## Trails of puffs

`src/puffs` is what contrails, missiles' smoke and flares' smoke are drawn
with: the texture the puffs ride in, their geometry, uniforms and material,
and the grids they are left on. Why a plume is drawn so is in
[contrails.md](contrails.md), "The plume, drawn as the eddies it is made of".

## Puffs and lines

What the soft effects share: a quad an instance with its attributes in fours
(`createQuadGeometry`, `sendQuads`), a premultiplied material that reads the
scene's depth itself, a sort that allocates nothing that grows (`DepthSort`),
and a Gaussian ball met by a ray in closed form (`gaussianPuff`). What each is
lit by, and what tears it, is its package's own.

With nothing to draw one quad of nothing still is: a pipeline built as the
first puff shows would stall that frame.

## A wing's shape and its lift

`src/wing` measures a wing from a model and works out what it lifts slower than
sound. The vapour is drawn from it and the flight model flies on it, so the two
agree on one wing, and neither package needs the other.

The lift comes from the planform: DATCOM's lift slope for the attached flow, and
Polhamus's suction analogy for what a swept leading edge's vortices add. It is
textbook, not CFD, and good to ten or twenty per cent.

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
