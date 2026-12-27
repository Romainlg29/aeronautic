---
title: Pausing and slow motion
description: "Hold every effect with your game, or slow them all down, in one place."
---

The effects run on real time by themselves. When your game pauses, tell them
once:

```tsx
import { EffectClock } from "@aeronautic/core/react";

export const Clock = ({ isPaused }: { isPaused: boolean }) => (
  <EffectClock timeScale={isPaused ? 0 : 1} />
);
```

Put it anywhere inside or outside the `<Canvas>`, once a page. `timeScale` is how
fast they all run: 0 holds them where they are, and the engines silent, 0.25 is slow motion. `<Airframe>`,
`<FlightModel>` and `<CameraShake>` follow it too. Take it out of the tree and they run at real
time again.

Each effect still has a `timeScale` of its own, and the two multiply.

## Without React

`effectClock` is the same clock:

```ts
import { effectClock } from "@aeronautic/core";

effectClock.timeScale = 0;
```

A class whose `update` you call with the frame's length, `Airframe` or
`FlightModel`, goes as far as you tell it: give it 0, or don't call it.
