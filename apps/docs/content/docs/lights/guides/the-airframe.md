---
title: The airframe
description: "Where the lights go, which way the lamps point, and the gear."
---

Each light is a component inside `<Lights>`, placed as any other group: by its
`position`, in metres, or on a node of the model with `target`. Inside a part
that moves, it moves with it.

## Position lights

```tsx
<NavigationLight side="left" target={nodes.Nav_L} /> // red
<NavigationLight side="right" target={nodes.Nav_R} /> // green
<NavigationLight side="aft" target={nodes.Nav_Tail} /> // white
```

The side decides the arc and the colour, as the rule has them: the left light
covers dead ahead to 110° left, the right one the same to the right, the aft
one the 140° astern. A light's intensity is worked out in the aircraft's
axes, from `forward` and `up`, not its node's, so the node can be turned any
way. `intensityScale` is how many times the rule's minimum it gives, and
`spill` how much of it goes past its arc.

## Anti-collision lights

```tsx
<AntiCollisionLight color="white" target={nodes.Strobe_Top} />
<AntiCollisionLight color="red" phaseSeconds={0.5} target={nodes.Beacon_Belly} />
```

`phaseSeconds` staggers a light's flashes: the seconds into the cycle its flash
begins. `flashesPerMinute`, `effectiveCandelas` and the flash's `pulse` are
each light's own too, at the rule's numbers by default.

## Landing and taxi lights

```tsx
<LandingLight onGear target={nodes.Landing} />
<LandingLight
  lamp="taxi"
  position={[0, -1.3, -6.2]}
  direction={[0, -0.05, -1]}
/>
```

| lamp      | peak       | spread (h × v) | what it is                     |
| --------- | ---------- | -------------- | ------------------------------ |
| `landing` | 600 000 cd | 11° × 12°      | A 600 W PAR-64 sealed beam.    |
| `taxi`    | 75 000 cd  | 50° × 10°      | A 250 W PAR-46: wide and flat. |

Or give the numbers: `{ peakCandelas, spreadDegrees: [h, v], temperatureKelvin }`. The
spread is taken as the full angle to a tenth of the peak, the way lamp
catalogues give it.

A lamp points along its own -Z, or its node's, unless `direction` gives
another in the same frame. Its pattern is laid level with the wings.

`onGear` holds it off until the gear is fully down.

## Switches, and the light they throw

`on` switches a light. `illuminates` says whether it lights the scene as well
as being seen, as one of three's lights: the landing and taxi lights do by
default.

## The model's lenses

The glare is each light from its candelas, the light's own disc its lens, so
a model whose lenses glow counts the light twice. Their glow is the model's
number, not the light's: the docs' fighter gives its nav lenses 8 in the
scene's units, some 600 000 cd/m² under earthkit's atmosphere, where a 40 cd
light through its 6 cm lens is about 14 000 cd/m². A lens a few pixels
across, that much brighter than the glare, is drawn or missed by where it
falls between the pixels, and a bloom turns that into a halo blinking as the
camera turns. Take the glow off the lenses of the lights `<Lights>` draws:
set their materials' `emissiveIntensity` to 0.
