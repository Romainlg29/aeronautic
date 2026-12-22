---
title: The aircraft
description: "Measuring and building an aircraft."
---

## `create_aircraft(object, options)`

`measure_shape` then `build_aircraft`. Takes both their options.

## `measure_shape(object, options)`

| option          | what it is                                          |
| --------------- | --------------------------------------------------- |
| `filter`        | Which meshes are the shape the air flies round      |
| `surfaces`      | Moving parts: `find_surfaces(object)` from controls |
| `resolution`    | Pixels along the longest side of each view, 128     |
| `forward`, `up` | Which way the model faces, -Z and +Y                |

Returns an `AircraftShape`: `wing` (wing-vapor's own capture, for
`<WingVapor measured>`), `body`, `fins` and `controls`.

## `build_aircraft(shape, options, object?)`

The [options](../../guides/the-aircraft/#what-you-give), and:

| option        | what it is                                                | by default      |
| ------------- | --------------------------------------------------------- | --------------- |
| `control`     | `"fly-by-wire"` or `"direct"`                             | `"fly-by-wire"` |
| `spoolS`      | How long the engines take to follow the throttle, seconds | 0.8             |
| `controlRate` | How fast the controls go, full throws a second            | 3               |

Give `object` if an engine's `at` is one of its nodes. Give `forward` and `up`
again if you measured with them.

## An engine

| field        | what it is                                                    |
| ------------ | ------------------------------------------------------------- |
| `settings`   | `AfterburnerParams`, or the seven numbers of `EngineSettings` |
| `at`         | A node of the model, or a point in its frame, metres          |
| `vectoring`  | `{ pitchRad, yawRad }`: how far the nozzle turns              |
| `maxThrustN` | Rated thrust, full power, standing at sea level               |
| `dryThrustN` | The same, dry                                                 |

## Limits

| field                 | by default |
| --------------------- | ---------- |
| `maxLoadFactor`       | 9          |
| `minLoadFactor`       | -3         |
| `maxAngleOfAttackRad` | 28°        |
| `rollRateRadPerS`     | 220°/s     |
| `sideslipRad`         | 10°        |
