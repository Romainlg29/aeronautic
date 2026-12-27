---
title: The glass
description: "The field of view, the combiner and where the head may be."
---

Two things bound what is seen, as on a real HUD:

- **The field of view** its optics cover: 25° by 22° by default, an F-16's. Its
  middle is 5° under the nose, so an approach's flight path is in it.
- **The combiner glass**, 0.3 m from the eye and 0.16 m square, its top leaning
  35° towards the pilot. The symbols show only through it.

Move the camera and the symbols stay on the world while the glass moves over
them, so those at its edge go out. For a wider view than a real HUD gives, raise
both:

```tsx
<Hud
  horizontalFieldOfViewRadians={degreesToRadians(40)}
  verticalFieldOfViewRadians={degreesToRadians(30)}
  glassWidthMeters={0.3}
  glassHeightMeters={0.3}
/>
```

## Round ones

`glassCornerMeters` rounds the glass's corners and `fieldCornerRadians` the
field's. Half their size makes a disc, as in an old HUD with one lens:

```tsx
<Hud
  horizontalFieldOfViewRadians={degreesToRadians(22)}
  verticalFieldOfViewRadians={degreesToRadians(22)}
  fieldCornerRadians={degreesToRadians(11)}
  glassCornerMeters={0.08}
/>
```

The corners of the field then go out, so draw the scales closer in.

## Modelling it

Only the light is drawn. The pane and its frame are the cockpit model's, or
yours: a transparent box, its middle where the defaults put it, at
`[0, -0.026, -0.299]` from the eye and turned 35° about x. What stands more than
a centimetre in front of the glass hides the symbols.

## Under an atmosphere

`<Hud>` draws in the scene, even inside `<Volumes>`, whose half resolution is too
coarse for its lines. When the sky is drawn over the finished scene it covers
the symbols too. Then give `pass` a volume pass of its own, from
`createVolumePass` or `createVolumeLayer` with `resolutionScale: 1`.

Next, [the brightness](../brightness/).
