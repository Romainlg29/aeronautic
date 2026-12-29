---
title: The aircraft
description: "What is measured off the model, what you give, and how to correct it."
---

`createAircraft(model, options)` measures the model and builds the aircraft.
On a detailed model it takes about a third of a second, so do it once.

## Measure the right shape

Leave out what the air doesn't fly round: the gear, its doors, pylons and
stores. And pass the moving parts, from
[`@aeronautic/controls`](../../../controls/start/introduction/), for their real
size, place and travel:

```tsx
import { findSurfaces } from "@aeronautic/controls";

const aircraft = createAircraft(scene, {
  massKilograms: 20_000,
  filter: (mesh) => !/Gear|Pylon|Missile/.test(mesh.name),
  surfaces: findSurfaces(scene),
  engines,
});
```

Do it before anything moves them: they are measured where they are. Without
`surfaces`, it assumes elevons on a tailless wing, or ailerons and an elevator,
and a rudder on every fin.

`measureShape` and `buildAircraft` are the two halves. Measure once and
build again for another mass or other engines. A shape is plain numbers and
typed arrays.

If you know the model ahead of time, the `flight-capture` command can work out
how it flies instead: see [captured aircraft](../captured-aircraft/).

## What you give

| option                        | what it is                                             | by default                    |
| ----------------------------- | ------------------------------------------------------ | ----------------------------- |
| `massKilograms`               | The mass, fuel and all                                 | required                      |
| `fuelKilograms`               | How much of the mass is fuel                           | none burns off                |
| `wheels`                      | See [on the ground](../on-the-ground/)                 | none                          |
| `centreOfMass`                | Where it is centred, in the model's frame              | the model's origin            |
| `inertiaKilogramSquareMeters` | Moments of inertia: pitch, yaw, roll                   | a jet fighter's, for its size |
| `engines`                     | See [engines and thrust](../engines-and-thrust/)       | none: a glider                |
| `leadingEdgeSharpness`        | 1 for a knife's edge, 0 for a round one                | 0.5, a thin fighter's         |
| `skinFriction`                | 0.0035 for a fighter, 0.0026 for an airliner           | 0.0035                        |
| `waveDragEfficiency`          | How much worse than ideal its volume is laid out       | 2                             |
| `limits`                      | The g, the angle of attack, the roll rate and the slip | a fighter's                   |

For an airliner, set `leadingEdgeSharpness: 0`, its skin friction, and limits
of about 2.5 g and 12 degrees.

## Fuel

With `fuelKilograms` the engines burn it as they push, and the aircraft gets
lighter: it climbs better, turns more easily and stands higher on its legs. When
it is gone, the engines stop. Without it nothing gets lighter, and they never do.

`model.read("fuel")` and `model.read("mass")` are in kilograms.
`place({ fuelKilograms: 2000 })` starts with less than all of it.

## Check it

The result is plain data. `aircraft.wingAreaSquareMeters` and `aircraft.spanMeters` are the
quickest check that the model is in metres and its wing was found.
