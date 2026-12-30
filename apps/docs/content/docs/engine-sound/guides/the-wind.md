---
title: The wind
description: "The wind on the wing, the gear, the flaps and an open bay, heard in a flyby."
---

With its engines at idle an aircraft still rushes by. The wind makes noise on the
wing's trailing edge, and far more on what is put out in it: the landing gear, the
flaps, an open bay.

Put an `<EngineSoundAirflow>` beside the engines:

```tsx
<EngineSound>
  <EngineSoundNozzle position={[-0.75, 0, 7]} />
  <EngineSoundNozzle position={[0.75, 0, 7]} />
  <EngineSoundAirflow />
</EngineSound>
```

The gear and the flaps are the flight's, and so is the speed. Nothing else is needed:
it gets louder as they come out. An `<EngineSound>` with no children has none, so add
it yourself.

## How much is out

Each is 0 to 1, or a function that reads it from the flight:

- **`gear`** and **`flaps`**: the flight's, unless you give them.
- **`open`**: anything else, by its name in the shape.

```tsx
<EngineSoundAirflow
  shape={data.airflow}
  gear={0}
  open={{ "bay open": isBayOpen ? 1 : 0 }}
/>
```

What is not named in `open` is shut.

## Whose airframe it is

By default it is a light fighter's, with no bay.

### From its real shape

The [`flight-capture`](../../../flight-model/guides/captured-aircraft/) command
measures it on the model: the wing, the fins and the flaps, each leg of the gear with
its wheels, and the hole each state leaves in the skin. Give that as `shape`:

```tsx
import { EngineSoundAirflow } from "@aeronautic/engine-sound/react";
import type { FlightData } from "@aeronautic/flight-model";

export const FighterWind = ({ data }: { data: FlightData }) => (
  <EngineSoundAirflow shape={data.airflow} />
);
```

`data` is what `readFlightData` reads. A file captured before that was measured has
none, and the light fighter's is used then: capture the model again. The names for
`open` are the states given to the command.

### By hand

Without a capture, `shape` is a list you can write:

```tsx
import type { AirflowPart } from "@aeronautic/core";
import { EngineSoundAirflow } from "@aeronautic/engine-sound/react";

const AIRLINER: AirflowPart[] = [
  { kind: "surface", areaSquareMeters: 122, chordMeters: 3.6, leanRadians: 0 },
  { kind: "flaps", areaSquareMeters: 21, chordMeters: 0.9, throwRadians: 0.6 },
  { kind: "wheels", count: 4, diameterMeters: 1.17, with: "gear" },
  { kind: "leg", lengthMeters: 5, wheelMeters: 1.17, with: "gear" },
];

export const AirlinerWind = () => <EngineSoundAirflow shape={AIRLINER} />;
```

An `opening` has a length along the wind, a width and a depth. `with` says what a part
comes and goes with: `"gear"`, or a name of your own for `open`.

**`isClean`** makes the wing 8 dB fainter, for one with no slat, flap track or gap in
it, as a glider's.

## How loud it is

A fighter with a wing of 73 m², straight under it at 100 m, before the air takes its
share:

|                        | 80 m/s | 150 m/s | 250 m/s |
| ---------------------- | ------ | ------- | ------- |
| clean                  | 74 dB  | 87 dB   | 97 dB   |
| gear down              | 82 dB  | 98 dB   | 111 dB  |
| weapon bay of 6 m open | 82 dB  | 97 dB   | 110 dB  |

A jet at full power is far over all of these. To hear the wind, take the throttle back,
and lower `fullScaleDecibels` on `<EngineSound>` for a slow aircraft.

## What it costs

It is one more source for the whole aircraft, however many wheels it has: about 4 µs a
frame. A part is in the audio graph only while it can be heard, so a gear that is up
costs nothing there.

[How it is worked out](../../how-it-works/the-wind/).
