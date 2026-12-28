---
title: The aircraft's wake
description: "Give the aircraft's mass and span, and its own wake carries what it drops."
---

A wing leaves two vortices turning behind it, and the air between them goes
down. Flares, their smoke and chaff are all dropped into that air, and it
carries them. How strongly depends on the aircraft:

| prop            | default  | what it does                                             |
| --------------- | -------- | -------------------------------------------------------- |
| `massKilograms` | `20_000` | A heavier aircraft leaves a stronger wake. `0`, no wake. |
| `spanMeters`    | `14`     | A wider wing leaves a wider, gentler one.                |
| `loadFactor`    | `1`      | In g. A 7 g pull leaves one seven times as strong.       |

The defaults are the docs' fighter. The airspeed and the air's density count
too: slow and high up, the wake is stronger.

```tsx
// An airliner-sized transport
<Countermeasures
  massKilograms={70_000}
  spanMeters={40}
  airspeedMetersPerSecond={150}
/>
```

Inside a `<FlightProvider>`, the load factor is the shared flight's, so a break
turn strengthens the wake by itself.

## The span from a captured shape

A [captured shape](../../../core/guides/captured-shapes/) has the span,
measured from the model. The mass is yours to give: no model holds it.

```tsx
import { Countermeasures } from "@aeronautic/countermeasures/react";
import type { CapturedShape } from "@aeronautic/core";

export const Defended = ({ capture }: { capture: CapturedShape }) => (
  <Countermeasures
    massKilograms={12_000}
    spanMeters={capture.airframe.spanMeters}
  />
);
```

If you know the wing loading rather than the mass, multiply it by the wing's
area.

[How it works](../../how-it-works/the-wake/) has the formulas.
