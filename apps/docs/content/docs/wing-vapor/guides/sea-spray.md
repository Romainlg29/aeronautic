---
title: Spray off the sea
description: "The water a wing's wake tears off the sea in a low pass."
---

Put `<WingVaporSeaSpray>` inside a `<WingVapor>`:

```tsx
<WingVapor>
  <WingVaporCapture measured={shape} lift={lift} />
  <WingVaporDefaults />
  <WingVaporSeaSpray seaY={0} />
</WingVapor>
```

[Over Yokohama](../../../core/examples/over-yokohama/) has it: start it "Low over
the bay".

## What lifts it

The airframe does. A wing that lifts leaves vortices behind it, and near the
water they blow along its surface. The harder the pull and the lower the wing,
the stronger that wind. Past about 7 m/s it tears drops off the sea.

So it comes and goes by itself:

- Level at 1 g and 9 m up, a fighter lifts nothing.
- Banked over in a turn, with a wingtip a metre or two off the water, it draws
  a wall of spray behind that tip.
- A roll or a sideslip loads one wing more, and that wing lifts more.

The shape and the lift are the vapor's: typed in, measured on the page, or
[captured ahead of time](../any-shape/#ahead-of-time). The engines add nothing.

## The sea

- `seaY` is its height, in the world.
- `sea` is a plane in the world instead, for a globe. It is read every frame, so
  change it in place.
- `isOverWater` is yours to say: over land, set it to false.
- `windMetersPerSecond` carries the spray away.

Call `clear()` on the component's ref after moving the aircraft somewhere else,
or the old spray stays where it was until it falls.

## How much of it

The wind at the water is worked out from the wing. How much water that wind lifts
is an estimate, as nobody has measured it under an aircraft. `liftPerMeter` and
`washSeconds` scale the amount. `dropMeters` is how big the drops are: smaller
ones look thicker and fall more slowly. `thresholdMetersPerSecond` is how readily the
sea gives them up.

`quality` sets how many puffs draw it, 3072 at `"high"`. `"low"` has 768.

## Without React

```ts
import { SeaSpray, WingVapor } from "@aeronautic/wing-vapor";

const vapor = new WingVapor({ object: jet, capture });
const spray = new SeaSpray({ vapor, seaY: 0 });

scene.add(vapor.mesh, spray.mesh);
```

Both meshes go in the scene: the lift is worked out as the vapor's is drawn, so with
`vapor.mesh.visible` at false the spray would follow an old one.
