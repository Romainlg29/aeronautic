# How the visual signature is captured

`crates/visual-capture` works out how an aircraft looks to the eye from its 3D model.
`crates/visual-signature` is the file it writes and the lookup, and
`packages/signatures/src/visual` the same lookup on a page. It says how far away someone sees
the aircraft, to go with the [radar's](radar-cross-section.md) and the
[infrared's](infrared-signature.md).

## Reflections, and not brightness

How bright an aircraft is changes with the sun, the sky and what is under it, and it turns
among them. So the file holds what the shape and the paint decide, and the lookup lights it:

- its **outline**, in square metres;
- what it **sends back** of each of nine shapes of light, spherical harmonics up to the
  second order. A matt surface keeps next to nothing of finer ones (Ramamoorthi and
  Hanrahan): with nine, a plate that faces the sun is 6 % too bright, and that is the most.

The light is the sun, a sky as bright all over and a ground as bright all over, worked out
once a frame. A look is then one product of two rows of nine numbers. Its **candelas** are
what the aircraft sends less what it hides. An aircraft as bright as the sky has none, and a
lamp's candelas can be added.

## The capture

Views from far off, drawn into a picture of which triangle is nearest, 4 cm to a cell. The
first time a side of a triangle is seen, 32 to 1,024 rays leave it, more for a large one and
more often where the cosine is larger, and those that meet nothing are added up by the nine
shapes. So intakes, bays and the roots of wings are as dark as they should be, and a wing
shades what is under it.

One view to an entry is enough, where the infrared takes four: against 25 finer views, on the
docs' fighter, no outline and no reflection was more than one step of its byte off (a quarter
of a decibel). It takes 7 s on 4 cores without a GPU for 221,000 triangles.

A material sends back its color's luminance. Textures are not read, so where one has the
color it takes 0.25, a mid grey's, and says so: `--paint` says better. The docs' fighter's
texture has a mean of 0.16.

## The file

The header and the square of directions of the other two. An entry is ten bytes: the outline
and what comes back under an even sky, a quarter of a decibel a step, and eight signed bytes,
the other shapes as shares of the latter. A state takes 11 kB. A symmetric aircraft has its left
side only, and a look from its right mirrors the light: three of the shapes change their sign.

A lookup is addition, multiplication, division, comparison and square roots, so Rust and a
page agree: on 200,000 random directions, lights and visibilities of the fighter, a million
numbers, none differed. The exponential is a short series squared eight times.

| Takes, on one core      | Rust   | Node   |
| ----------------------- | ------ | ------ |
| A look, and is it seen? | 120 ns | 200 ns |
| A look, and its range   | 300 ns | 440 ns |
| The light, once a frame |        | 50 ns  |

None allocates.

## What the eye needs

- **Contrast.** Crumey's fit to Blackwell's measurements gives the least contrast an observer
  sees, by the background's brightness and the target's size, from daylight to starlight.
  Something small needs a contrast that goes with one over its area: the eye only adds up its
  light. Large, it needs 0.3 % by day. Between the two Crumey joins them with powers, which
  differ between machines in their last bits; a term in the square root of both is within 8 %.
- **The field.** A laboratory's observer knows where and when to look, so twice the contrast
  is asked for, `fieldFactor`.
- **The air** takes contrast exponentially, down to 5 % at the visibility, by its definition.
  That is how far away a large black thing is seen, so what has no more contrast than black is
  never seen from farther.
- **Parts.** No aircraft is as bright all over as the sky: one that matches on the whole still
  has 2 % of contrast, for its shadows and its glass.
- **The search.** To see is not to notice. Andrews measured how often pilots who scan the sky
  find an aircraft: 17,000 times a second for each steradian it covers when they expect
  nothing, and 140,000 when they were told where to look. He leaves out its contrast, and here
  the rate goes with it, so 17,000 is a dark aircraft's.

## Checked

`crates/visual-capture/tests/known_shapes.rs` and `crates/visual-signature/tests/file.rs`:

| What                                                           | Found            | Known         |
| -------------------------------------------------------------- | ---------------- | ------------- |
| A sphere in the sun, from 0°, 45° and 90° off it: Lambert's    | within 8 %       |               |
| A sphere under an even sky: its paint's brightness             | within 1 %       |               |
| A DC-3 comes into a crew's sight, who knew where to look       | 18 to 23 km      | 17.3 to 23 km |
| An Avenger, dark, and with lamps that match it to the sky      | 17 and 2.8 km    | 19 and 2.7 km |
| 70 ft² closing at 120 kt is found 24 s before it meets a pilot | within 1 % of it | 54.85 %       |

The third and the fourth depend on estimates: no source at hand gives the areas (20 to 45 m²
and 15 m²), nor the visibility (50 km). The factor of 2 and the 2 % were chosen with these two
in view, so they are a fit more than a proof. The Avenger's lookouts also had binoculars. The
last is Andrews's own model.

The docs' fighter on a clear day, 30 km of visibility and the sun halfway up on its left,
against the sky:

| From                | Outline | Contrast | Seen from |
| ------------------- | ------- | -------- | --------- |
| Ahead               | 7.5 m²  | -0.48    | 9 km      |
| 45° off the nose    | 20 m²   | -0.28    | 10 km     |
| The side in the sun | 25 m²   | -0.34    | 12 km     |
| The side in shade   | 25 m²   | -0.74    | 15 km     |
| Below               | 94 m²   | -0.91    | 22 km     |

## How far to trust it

- It has not been compared with a fighter that was measured. Take a range as right within a
  factor of about 1.5, and more surely in how it changes.
- **Glints are left out.** The sun in a canopy or on a polished skin is seen from much farther,
  for a moment. So are contrails, smoke, the burner and lamps: add candelas for the last two.
- Light that bounces from one part of the aircraft to another is left out, so shaded parts are
  a little too dark.
- The sky is as bright all over. A real one is brighter near the horizon and about the sun:
  pass what is behind the aircraft as `backgroundNits`.
- Against the ground, only its brightness counts, and not its clutter. The haze between is
  taken to be as bright as what is behind.
- Color is left out: from afar the eye sees none.

## Sources

- H. R. Blackwell, "Contrast thresholds of the human eye", Journal of the Optical Society of
  America 36, 1946, by the fit of
  [A. Crumey, "Human contrast threshold and astronomical visibility"](https://arxiv.org/abs/1405.4209),
  Monthly Notices of the Royal Astronomical Society 442, 2014.
- J. W. Andrews,
  [_Unalerted Air-to-Air Visual Acquisition_](https://www.airproxboard.org.uk/media/243nt4n2/andrews-mit-paper-visual-acquisition-theory-andrews_1991_atc-152_ww-15318.pdf),
  MIT Lincoln Laboratory ATC-152, 1991: the search.
- W. D. Howell, _Determination of daytime conspicuity of transport aircraft_, 1957, as quoted
  by [Watson, Ramirez and Salud, "Predicting visibility of aircraft"](https://pmc.ncbi.nlm.nih.gov/articles/PMC2680596/),
  PLoS ONE 4, 2009: the DC-3.
- V. Bush, J. Conant et al., _Visibility Studies and Some Applications in the Field of
  Camouflage_, NDRC, 1946, as quoted by [Wikipedia](https://en.wikipedia.org/wiki/Yehudi_lights):
  the Avenger.
- R. Ramamoorthi and P. Hanrahan, "An efficient representation for irradiance environment
  maps", SIGGRAPH 2001.
