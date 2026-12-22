# How `@aeronautic/lights` works

The reasons and the physics behind the code, moved out of its comments. Each section is named where the code points to it.

## The landing and taxi lights' beams

A lamp's catalogue gives its peak, its beam's spread across and up, and
its colour. The spread is the full angle out to a tenth of the peak, as
lamp catalogues mostly give it. A sealed-beam lamp's pattern falls off
smoothly from its axis, so it is taken as an elliptical Gaussian through
those points:

I = I₀ exp(-ln 10 ((θh / (Wh/2))² + (θv / (Wv/2))²)),

θh and θv the angles off the axis across and up, Wh and Wv the spreads.
The beam lights what it reaches, as I/r², and is seen in the air it
crosses: the molecules and the haze scatter a little of it towards the
eye, the haze mostly forward, which is why a beam is brightest looking
back along it

## A beam's light in the air

Each pixel its cone covers finds where its ray is inside the beam and sums
the light the air scatters to the eye along that stretch. The lamp's light
falls off as 1/r², so the samples are laid evenly in the angle it sees them

## The lights' colours, from their chromaticity

The rule gives aviation red, green and white as regions of the CIE 1931
chromaticity diagram (25.1397). A light is a point in its region: an LED's
narrow line, near the spectral locus, or a hot filament's or an arc's
blackbody, on the Planckian locus. Core's `chromaticityRgb` turns the
point into its colour, and `planckian` a temperature into the point

## The anti-collision lights' flashes, and how bright the eye finds them

A flash shorter than a few tenths of a second looks dimmer than its peak:
the eye adds light up over about 0.2 s. Blondel and Rey (1911) put it as
an effective intensity, the steady light that looks as bright,

Ie = ∫ I dt / (0.2 + t₂ - t₁),

over the part of the flash from t₁ to t₂ that makes it largest, which is
where the intensity at both ends equals Ie. CS/FAR 25.1401 sets the
anti-collision lights' minima in effective intensity, so that is what a
light is given by. A 0.2 ms xenon flash of 400 cd effective peaks near
400 000 cd; drawn as that for one frame it would be sixty times too bright,
and drawn as 400 cd for one it would be a fifth as bright as it looks. The
eye sees a flash as Ie held for 0.2 s + (t₂ - t₁), which carries the
flash's whole light, so that is how it is drawn

## The position lights, as CS 25 and FAR Part 25 specify them

Three lights say which way an aircraft is going: red on the left, green on
the right, white astern. Each covers its own dihedral angle (25.1387) at no
less than the minimum intensities of 25.1391 and 25.1393, and spills into
its neighbours' by no more than the maxima of 25.1395. What a real light
gives is the least the rule allows, so that is what is drawn: the minima,
joined linearly from each band's edge to the next, never below any of them,
and the spill the rule allows past each edge, falling geometrically between
the overlap areas' limits

Angles here are in the aircraft's own axes, in degrees: the azimuth from
dead ahead, positive to the left, and the elevation above the horizontal
plane through the longitudinal axis

## The dials split the way the lights do

Where each light is, and which way a beam points, is the airframe's: a
position in the component's frame, or a node of the model, read every
frame so a light on a moving part moves with it. What each kind of light
gives is the rule's: the position lights' minima, the anti-collision
lights' effective intensity and rate, a lamp's catalogue. The air between
them and the eye is the day's, and the eye itself the look's
