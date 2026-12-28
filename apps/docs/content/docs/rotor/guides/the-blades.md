---
title: The blades
description: "A shutter on a turning rotor, and a model's own blades."
---

`<RotorBlades>` draws the disc the blades sweep, each point as opaque as the
share of the exposure a blade was over it. `shutterSeconds` is how long the
shutter is open:

- **1/60 s**, the default, is a whole frame of a display's: at 27 rad/s a blade
  streaks over a fourteenth of a turn. A film camera's is 1/48 s.
- **1/1000 s** freezes them, as a photograph does.
- **A whole turn over the number of blades**, or more, and they are an even
  disc.

At a standstill the blades are there as they are, so one component draws a
start-up from end to end.

## A propeller

A propeller is a rotor that lifts forward. Its blades are turned to the disc, by
`bladePitchRadians` at three quarters of the radius and `twistRadians` less at
the tip than at the root. From a side the coming blades look wide and the going
ones thin.

```tsx
import { Rotor, RotorBlades } from "@aeronautic/rotor/react";

export const Propeller = () => (
  <Rotor
    position={[0, 0, -3]}
    up={[0, 0, -1]}
    forward={[0, 1, 0]}
    radiusMeters={0.95}
    blades={2}
    chordMeters={0.14}
    rootMeters={0.12}
    coningRadians={0}
    twistRadians={0.4}
    bladePitchRadians={0.3}
    rotorSpeedRadiansPerSecond={250}
  >
    <RotorBlades />
  </Rotor>
);
```

Give it only `<RotorBlades>`: the vortices and the outwash are a helicopter's,
under a disc that lies flat.

## A model's own blades

Hide them while `<RotorBlades>` is drawn. To keep them for a rotor at rest, swap
as it slows, and hold the two together with `azimuthRadians`, where the first
blade is, radians round from the tail:

```tsx
useFrame(() => {
  const { current: main } = rotor;

  if (!main) return;

  mainRotorNode.rotation.y = main.azimuthRadians;
});
```

## What it leaves out

The blades have no thickness: seen edge on the disc is a line, and they cast no
shadow. Their flapping and droop at rest are not drawn. `coningRadians` lifts the
disc into the shallow cone a loaded rotor makes.
