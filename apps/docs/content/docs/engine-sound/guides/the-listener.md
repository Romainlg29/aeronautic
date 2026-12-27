---
title: The listener
description: "Where it is heard from, the first click, and cuts."
---

## The ears

It is heard from three's `AudioListener` on the canvas's camera: your own if it
has one, or one it puts there. Give `listener` to hear from somewhere else, and
`listener={null}` for silence.

The scene must be in metres, or the delay and the pitch are wrong.

## The first click

A browser plays nothing until the page is clicked, touched or a key is pressed. In
React the first of them starts it. `isPlaying` says whether it has:

```tsx
import { useEngineSound } from "@aeronautic/engine-sound/react";
import { Html } from "@react-three/drei";

// A child of <EngineSound>
export const Prompt = () => {
  const isPlaying = useEngineSound((sound) => sound.isPlaying);

  return isPlaying ? null : <Html>Click for sound</Html>;
};
```

## What moves

The sound runs through still air, whichever way the scene shows it:

- **The aircraft moves through the scene**, past a camera on the ground. Give the
  airspeed if you know it. Left at 0, it is read from how the aircraft moves.
- **The aircraft stays and the air goes by**, with a camera that keeps up with it.
  The airspeed tells them apart: the pitch stays put, as it does in formation, and
  the sound comes from further aft.

## Cuts

Moving the camera is a move through the air: an instant one is taken as a cut, and
is not heard as a rush of pitch. When the aircraft itself is put somewhere new,
forget the way it had come:

```tsx
const sound = useRef<EngineSoundHandle>(null);

const respawn = () => {
  jet.position.set(0, 300, 0);
  sound.current?.reset();
};
```

When no frame is drawn, as in a hidden tab, it fades out after 0.4 s.
