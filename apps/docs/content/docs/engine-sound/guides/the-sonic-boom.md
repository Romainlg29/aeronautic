---
title: The sonic boom
description: "The bang of an aircraft faster than sound, and what sets it."
---

An aircraft faster than sound drags a cone of shock waves behind it. When the cone
goes by, you hear a bang, or two: one off the nose, one off the tail. Until then
there is silence, and after it the engines.

Put an `<EngineSoundBoom>` beside the engines. It has no position: it is the whole
aircraft's.

```tsx
<EngineSound>
  <EngineSoundNozzle position={[-0.75, 0, 7]} />
  <EngineSoundNozzle position={[0.75, 0, 7]} />
  <EngineSoundBoom />
</EngineSound>
```

An `<EngineSound>` with no children has one already. There is nothing to trigger:
it comes when the cone does, at the speed and the distance the aircraft flies.

## Whose boom it is

By default it is a light fighter's. Three numbers say another's:

- **`lengthMeters`**, 15: a longer aircraft's boom is longer, and its two bangs
  further apart.
- **`crossSectionSquareMeters`**, 2.5: the most of it a cut across goes through.
- **`massKilograms`**, 12 000: its wings push the air down by as much, which
  counts for more the heavier and the higher it is, heard under it.

| aircraft | length | cross-section | mass       |
| -------- | ------ | ------------- | ---------- |
| F-104    | 16.7 m | 2.5 m²        | 8 500 kg   |
| SR-71    | 32.7 m | 9 m²          | 50 000 kg  |
| Concorde | 62 m   | 16 m²         | 130 000 kg |

The cross-sections are estimates. The load factor counts too: a pull makes it
louder.

### From its real shape

The [`flight-capture`](../../../flight-model/guides/captured-aircraft/) command also
saves how the model's volume and lift are spread along it. Give that as `shape`, and
the boom is this aircraft's own, with a shock for each part that pushes the air aside:

```tsx
import { EngineSoundBoom } from "@aeronautic/engine-sound/react";
import type { FlightData } from "@aeronautic/flight-model";

export const FighterBoom = ({ data }: { data: FlightData }) => (
  <EngineSoundBoom shape={data.boom} massKilograms={20_000} />
);
```

`data` is what `readFlightData` reads. The shape replaces the length and the
cross-section, but the mass is still yours to give. A file captured before version 3
has no boom, and the length and the cross-section are used then: capture the model
again.

Up close the shocks of the nose, the wing and the tail are heard apart. They catch up
with each other on their way, and some kilometers off only two are left.

## Shaking the camera

`onBoom` is called as it arrives, even before the browser lets the sound play. Give
its strength to core's [`<CameraShake>`](../../../core/guides/camera-shake/):

```tsx
import { useCameraShake } from "@aeronautic/core/react";
import { EngineSoundBoom } from "@aeronautic/engine-sound/react";

// Inside <EngineSound>, itself inside <CameraShake>
export const ShakingBoom = () => {
  const jolt = useCameraShake((shake) => shake.jolt);

  return (
    <EngineSoundBoom
      onBoom={({ overpressurePascals, durationSeconds }) =>
        jolt([0, overpressurePascals / 2000, 0], durationSeconds)
      }
    />
  );
};
```

It also gives `delaySeconds`, how long ago the shock left the aircraft.

## When there is none

- **Flying along**, in the cockpit or beside it: you stay where you are in the cone.
- **High up, just over Mach one**: the air is warmer near the ground and bends the
  shock back up. At 11 km that is up to about Mach 1.15.
- **Far to the side** of a high aircraft, for the same reason.
- **When the camera cuts** across the cone.

The way up is the scene's +Y. On a globe, give `worldUp`.

[How it is worked out](../../how-it-works/the-sonic-boom/).
