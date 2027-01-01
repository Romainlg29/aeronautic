---
title: The light a plume throws
description: "How the plumes light the aircraft and the ground, what it costs, and how to turn it off."
---

A lit burner lights what is round it: the tail, the ground, the sea. The batch
does this by itself, with one of three's lights. There is nothing to place and
nothing to tune: its colour, its strength and its length are the plume's own,
added up from what its gas emits at its temperature. A dry engine throws none.

It shows at dusk and at night. By day the sun drowns it, as it does a real one.

## What it lights

Every material that three's lights light: `MeshStandardMaterial`,
`MeshPhysicalMaterial` and the others, and the node materials built on them.
A `MeshBasicMaterial`, or a sea that only mirrors the sky, such as three's own
`WaterMesh`, shows nothing.

A glossy surface mirrors the flame as the streak it is, one an engine: the calmer
the water, the sharper. Phong and toon materials show a round spot instead.

It casts no shadow: a wing between the flame and the sea does not darken it.

## How many lights

While a burner is lit, its light costs every lit pixel of the scene about what
five of three's point lights would, so there are few. Once it is out, the light
costs next to nothing. The plumes side by side, such as both engines of a fighter, share
one. With more aircraft than lights, the brightest from the camera have them.

| quality  | lights |
| -------- | ------ |
| `low`    | 0      |
| `medium` | 1      |
| `high`   | 1      |
| `ultra`  | 2      |

Or give your own: `quality={{ lights: 2 }}`, and `quality={{ lights: 0 }}` for
none. That is per batch, and nozzles without an `<AfterburnerBatch>` have one
batch for each preset and flight.

```tsx
<AfterburnerBatch preset="afterburner" quality={{ lights: 0 }}>
  <Afterburner position={[0, 0, 5]} />
</AfterburnerBatch>
```

Three compiles every lit material again when the number of lights changes. So
set it once, and not to switch the light on and off: an engine throttled back
keeps its light, at no intensity.

## Its strength

It follows the batch's `exposure`, as the flame does: a surface is as bright
beside the flame as it would be in a photograph of both. `plumeGlow`, from
`@aeronautic/afterburner/physics`, gives the light of any engine without
drawing it.

The `temperature`, `emission` and `radiance` [hooks](../shader-hooks/) change what is drawn in the
shader only: the light stays the one of the engine's settings.

In the vanilla class, `batch.lights` holds the lights.
