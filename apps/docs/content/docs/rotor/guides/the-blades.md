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

The blades are flat: seen edge on the disc is a line, and they cast no shadow.
Their pitch, flapping and droop at rest are not drawn. `coningRadians` lifts the
disc into the shallow cone a loaded rotor makes.
