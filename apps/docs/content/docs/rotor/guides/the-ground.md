---
title: The ground
description: "What the downwash lifts, by what the ground is made of."
---

`surface` is what the ground is made of: a name, or the numbers.

| name    | what it is                      | what it does                             |
| ------- | ------------------------------- | ---------------------------------------- |
| `dust`  | desert silt, 20 µm grains aloft | hangs in the air and closes over the cab |
| `sand`  | 90 µm grains                    | thinner, and falls out                   |
| `snow`  | fresh and dry                   | whiteout                                 |
| `water` | spume off the sea, 150 µm drops | a ring of spray, low over the water      |
| `hard`  | concrete, a deck, wet grass     | nothing                                  |

`groundY` is how high it is in the world. The ground is taken as flat, at that
height: over terrain, write the height under the hub as the aircraft moves. The
dust already in the air stays where it is.

```tsx
<Rotor position={[0, 3.8, 0]} surface="water" groundY={seaLevel} />
```

## Another ground

Give the numbers to change, over dust's:

```tsx
import { liftedByClay, liftThreshold } from "@aeronautic/rotor/physics";

const LATERITE = {
  albedo: [0.92, 0.62, 0.42],
  liftPerMeter: liftedByClay(0.12),
  thresholdMetersPerSecond: liftThreshold(150e-6, 2650),
} as const;

<Rotor surface={LATERITE} />;
```

`liftPerMeter` is the one that decides how thick the cloud gets. It climbs
tenfold for 7 % more clay in the soil, and real soils differ by more than that.
For snow and water it is an estimate.

Changing the surface clears what was in the air.

## The wind

`windMetersPerSecond` is the wind in the world's axes, and carries the cloud
off. A helicopter hovering in it flies through the air at the same speed: give
that as `airspeedMetersPerSecond`, and the downwash leans with it.

## What else the downwash moves

`airVelocityAt` gives the air's velocity at a point, for grass, a windsock or
your own particles:

```tsx
useFrame(() => {
  rotor.current?.airVelocityAt(sock.position, air);
});
```

`state` holds what it comes to: `outwashMetersPerSecond`,
`liftedKilogramsPerSecond`, `heightMeters` and the rest.
