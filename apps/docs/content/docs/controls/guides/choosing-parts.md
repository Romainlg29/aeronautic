---
title: Choosing the parts
description: "Drive every part an Airframe has, or pick them one by one inside it."
---

An `<Airframe>` finds the model's parts and moves them. What drives them is
what is inside it: without children that is `<AirframeDefaults>`, every kind of
part, the way a fighter's are driven. Put your own inside to choose.

## One by one

Put inside it the parts that should move, and nothing else does:

```tsx
import {
  Airframe,
  AirframeCockpit,
  AirframeElevons,
  AirframeEngine,
  AirframeGear,
  AirframeRudders,
} from "@aeronautic/controls/react";

<Airframe object={gltf.scene} animations={gltf.animations}>
  <AirframeElevons />
  <AirframeRudders />
  <AirframeGear />
  <AirframeCockpit />
  <AirframeEngine side="left" />
  <AirframeEngine side="right" />
</Airframe>;
```

A part left out rests where the model put it. A part that mounts or unmounts
takes its drive with it, so `{armed && <AirframeAirbrakes />}` works.

## The parts

| component                    | kinds                                                      | from the flight                           |
| ---------------------------- | ---------------------------------------------------------- | ----------------------------------------- |
| `<AirframeAilerons>`         | `aileron`                                                  | `roll`                                    |
| `<AirframeElevators>`        | `elevator`                                                 | `pitch`                                   |
| `<AirframeElevons>`          | `elevon`                                                   | `pitch` and `roll`, 60 % pitch by default |
| `<AirframeStabilators>`      | `stabilator`                                               | `pitch` and `roll`, 60 % pitch by default |
| `<AirframeCanards>`          | `canard`                                                   | `pitch`                                   |
| `<AirframeRudders>`          | `rudder`                                                   | `yaw`                                     |
| `<AirframeFlaps>`            | `flap`                                                     | `flaps`                                   |
| `<AirframeLeadingEdgeFlaps>` | `leadingEdgeFlap`                                          | `angleOfAttackRadians`, and `flaps`       |
| `<AirframeAirbrakes>`        | `airbrake`                                                 | `airbrake`                                |
| `<AirframeSpoilers>`         | `spoiler`                                                  | `airbrake`                                |
| `<AirframeDragRudders>`      | `dragRudder`                                               | `airbrake`, and `yaw` on one side         |
| `<AirframeGear>`             | `gear`, `gearDoor`, `gearLever`, the clip                  | `gear`                                    |
| `<AirframeCockpit>`          | `stickPitch`, `stickRoll`, `pedal`, `throttleLever`        | `pitch`, `roll`, `yaw`, `throttle`        |
| `<AirframeEngine>`           | `nozzlePitch`, `nozzleYaw`, `nozzlePetal`, the nozzle clip | `pitch`, `yaw`, `throttle`                |

## Narrowing a part

Every part takes the same selection, to drive fewer parts than its whole kind:

| prop     | meaning                                             |
| -------- | --------------------------------------------------- |
| `side`   | only the parts on `left`, `right` or `centre`       |
| `parts`  | only these, by node name: `["CTRL_Elevon_Outer_L"]` |
| `group`  | only the parts of this rig group                    |
| `filter` | only the parts this function keeps                  |

Given `parts` or `group`, a part component takes them whatever their kind:
`<AirframeAilerons parts={["CTRL_Elevon_Outer_L", "CTRL_Elevon_Outer_R"]} />` drives
the outer elevons as ailerons.

## When two claim one part

When several drives claim a part, the most specific wins: one naming the part,
over one naming its group, over one naming its kind. A `side` makes any of them
a little more specific, and of two as specific, the later one wins. So you can
drive everything with `<AirframeDefaults>`, then take one part over:

```tsx
<Airframe object={gltf.scene}>
  <AirframeDefaults />
  {/* The outer elevons roll only */}
  <AirframeElevons
    parts={["CTRL_Elevon_Outer_L", "CTRL_Elevon_Outer_R"]}
    pitchShare={0}
  />
</Airframe>
```

When a drive goes away, its parts go to the next drive that claims them, or
rest.

## Each engine

`<AirframeDefaults>` puts an `<AirframeEngine>` on each side the model has a nozzle or
an exhaust anchor on. Its props are given to each, and its children are put
inside each. See [Engines](../engines/).

Next, [shape how they move](../shaping-moves/).
