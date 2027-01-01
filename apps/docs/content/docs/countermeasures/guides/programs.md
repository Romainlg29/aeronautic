---
title: Programs
description: "Bursts, salvos and taking turns."
---

A dispenser set, an ALE-47's say, fires to a program the crew or the threat
picks. Its fields are props:

| field                  | default   | what it is                                                        |
| ---------------------- | --------- | ----------------------------------------------------------------- |
| `burst`                | `2`       | Flares in each burst.                                             |
| `burstIntervalSeconds` | `0.25`    | Between the flares of a burst, seconds.                           |
| `salvo`                | `4`       | Bursts in the salvo.                                              |
| `salvoIntervalSeconds` | `1`       | Between the starts of two bursts, seconds.                        |
| `alternate`            | `true`    | Whether the dispensers take turns, or each leaves from the first. |
| `payload`              | `"flare"` | What each release throws: `"flare"` or `"chaff"`.                 |

By default, then, eight flares over three and a quarter seconds, from both
sides in turn: a pattern as wide as the aircraft, and as long as its speed
carries it in that time.

```tsx
// One flare a side, at once, and nothing more
<Countermeasures burst={2} burstIntervalSeconds={0} salvo={1} />
```

```tsx
// The same program, as chaff
countermeasures.current?.fire({ payload: "chaff" });
```

`fire(program)`, on the ref or from `useCountermeasures`, overrides the program
for one press. `stop()`
drops what is still to come of it; the flares already out burn on. `clear()`
puts them all out.

`programReleases(program, dispensers)` in `/physics` gives the schedule
itself: each release's time from the press, and its dispenser.

## Where they leave from

Put a `<CountermeasuresDispenser>` inside for each, at a `position` or on a
node of the model, its `target`:

```tsx
import {
  Countermeasures,
  CountermeasuresDispenser,
} from "@aeronautic/countermeasures/react";

<Countermeasures>
  <CountermeasuresDispenser position={[-1, -0.57, 5]} />
  <CountermeasuresDispenser position={[1, -0.57, 5]} direction={[0.5, -1, 0]} />
</Countermeasures>;
```

They take turns in the order they are written.

## Many at once

`quality` caps how many are drawn at once, the oldest dropped first, how fine
their smoke is, how many chaff clouds, and how many of the brightest flares light the scene:

| quality  | flares | puffs a flare | chaff | point lights |
| -------- | ------ | ------------- | ----- | ------------ |
| `low`    | 16     | 192           | 16    | 0            |
| `medium` | 32     | 256           | 32    | 1            |
| `high`   | 64     | 384           | 64    | 2            |
| `ultra`  | 128    | 512           | 128   | 4            |

A flare burns about three seconds, so even `low` holds a long program. A
chaff cloud lasts about half a minute.

## Where the flares are

`flares` lists the ones in the air, for a seeker to chase: each one's
`position` in the world, its `velocity` through the air, its `ageSeconds`, its
flame's `radiusMeters` and whether it is `lit` yet. It is on the ref, and on the class without React:

```tsx
import {
  Countermeasures,
  type CountermeasuresHandle,
} from "@aeronautic/countermeasures/react";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";

const Decoys = () => {
  const countermeasures = useRef<CountermeasuresHandle>(null);

  useFrame(() => {
    for (const { position, lit } of countermeasures.current?.flares ?? []) {
      if (lit) seeker.consider(position);
    }
  });

  return <Countermeasures ref={countermeasures} />;
};
```

How brightly each shines beside the aircraft is in
[Infrared signature](/docs/signatures/guides/infrared-signature).

The list and its flares are kept from frame to frame and written as they are
drawn, so read them each frame and copy what you keep.
