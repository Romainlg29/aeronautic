---
name: hear-the-engines
description: >
  Use when an aircraft in three.js or React Three Fiber should be heard: jet, airliner or rocket engine sound that
  follows the throttle, afterburner roar and crackle, turbine whine, a flyby with its Doppler shift and delay, a sonic
  boom, the wind on its gear, flaps and open bays, a propeller, a helicopter's rotor; or when the engine sound is silent, too quiet, too loud, or jumps in pitch.
metadata:
  purpose: "Documents @aeronautic/engine-sound: <EngineSound> and its EngineSoundNozzle, EngineSoundPropeller, EngineSoundRotor, EngineSoundAirflow and EngineSoundBoom parts, engine presets, the throttle, loudness, the listener and the first click, resets, and the vanilla class."
  type: framework
  framework: "react"
  library: "@aeronautic/engine-sound"
  library_version: "1.0.0-beta.2"
sources:
  - "Romainlg29/aeronautic:packages/engine-sound/src/EngineSound.ts"
  - "Romainlg29/aeronautic:packages/engine-sound/src/engine.ts"
  - "Romainlg29/aeronautic:packages/engine-sound/src/engineSoundOptions.ts"
  - "Romainlg29/aeronautic:packages/engine-sound/src/airflow/airflowOptions.ts"
  - "Romainlg29/aeronautic:packages/core/src/airflowTypes.ts"
  - "Romainlg29/aeronautic:packages/engine-sound/src/blades/bladeOptions.ts"
  - "Romainlg29/aeronautic:packages/engine-sound/src/boom/boomOptions.ts"
  - "Romainlg29/aeronautic:packages/engine-sound/src/boom/boomShape.ts"
  - "Romainlg29/aeronautic:packages/engine-sound/src/react/EngineSound.tsx"
  - "Romainlg29/aeronautic:packages/engine-sound/src/react/EngineSoundAirflow.tsx"
  - "Romainlg29/aeronautic:packages/engine-sound/src/react/EngineSoundBlades.tsx"
  - "Romainlg29/aeronautic:packages/engine-sound/src/react/EngineSoundBoom.tsx"
  - "Romainlg29/aeronautic:packages/engine-sound/src/react/EngineSoundNozzle.tsx"
requires:
  - "@aeronautic/core#share-one-flight"
---

# Engine sound

The noise is worked out from the engine and made in Web Audio: there are no files to load. You say where the nozzles are,
which engines they are and how hard they run.

## Setup

```sh
pnpm add @aeronautic/engine-sound@beta @aeronautic/core@beta three@~0.188
```

```tsx
import { EngineSound, EngineSoundNozzle } from "@aeronautic/engine-sound/react";

export const JetSound = ({ throttle }: { throttle: number }) => (
  <EngineSound throttle={throttle}>
    <EngineSoundNozzle position={[-0.75, 0, 7]} />
    <EngineSoundNozzle position={[0.75, 0, 7]} />
  </EngineSound>
);
```

Put it inside the aircraft, in metres. `throttle` is 0 idle, 1 military power, 1.1 full reheat. It is heard from the
canvas's camera, and starts with the page's first click or key press.

## Core Patterns

### Another engine

`preset` is `fighter` (the default), `airliner` or `rocket`. Any of its numbers is a prop over it, with the
afterburner's names for the exhaust.

```tsx
import { EngineSound, EngineSoundNozzle } from "@aeronautic/engine-sound/react";

export const AirlinerSound = () => (
  <EngineSound>
    <EngineSoundNozzle preset="airliner" position={[-5.7, -1, 0]} />
    <EngineSoundNozzle preset="airliner" position={[5.7, -1, 0]} />
  </EngineSound>
);
```

### On a model, with the flight

Inside a `<FlightProvider>` the throttle, the airspeed and the altitude are the flight's. Inside controls'
`<AirframeDefaults>` or `<AirframeEngine>`, `<EngineSoundNozzle />` needs no position: it sits on the exhaust and runs at
that engine's throttle. Elsewhere, `target={nodes.Exhaust_L}`.

### Propellers and helicopters

```tsx
import {
  EngineSound,
  EngineSoundPropeller,
  EngineSoundRotor,
} from "@aeronautic/engine-sound/react";

// What the blades do is a number, or a function of the flight
export const LightAircraftSound = () => (
  <EngineSound fullScaleDecibels={115}>
    <EngineSoundPropeller
      position={[0, 0, -2]}
      radiusMeters={0.95}
      blades={2}
      chordMeters={0.14}
      rotorSpeedRadiansPerSecond={({ throttle }) => 80 + 180 * throttle}
      thrustNewtons={({ throttle }) => 1900 * throttle}
      shaftPowerWatts={({ throttle }) => 119_000 * throttle}
    />
  </EngineSound>
);

// The numbers <Rotor> of @aeronautic/rotor is drawn by. The tail's lifts aside
export const HelicopterSound = () => (
  <EngineSound fullScaleDecibels={115}>
    <EngineSoundRotor
      position={[0, 3.8, 0]}
      radiusMeters={8.18}
      blades={4}
      chordMeters={0.53}
      massKilograms={8000}
      rotorSpeedRadiansPerSecond={27}
    />
    <EngineSoundRotor
      position={[0.35, 3.9, 9.8]}
      up={[1, 0, 0]}
      radiusMeters={1.68}
      blades={4}
      chordMeters={0.25}
      massKilograms={400}
      rotorSpeedRadiansPerSecond={124}
    />
  </EngineSound>
);
```

They sit at the hub. Only the blades are heard: a turboprop's exhaust is an `<EngineSoundNozzle>` beside them. Without React
it is `propellers` and `rotors` in the options, or `sound.addPropeller({ at, … })` and `sound.addRotor({ at, … })`.

### The wind: gear, flaps and open bays

```tsx
import {
  EngineSound,
  EngineSoundAirflow,
  EngineSoundNozzle,
} from "@aeronautic/engine-sound/react";
import type { FlightData } from "@aeronautic/flight-model";

export const FlybySound = ({
  data,
  isBayOpen,
}: {
  data: FlightData;
  isBayOpen: boolean;
}) => (
  <EngineSound>
    <EngineSoundNozzle position={[0, 0, 7]} />
    <EngineSoundAirflow
      shape={data.airflow}
      open={{ "bay open": isBayOpen ? 1 : 0 }}
    />
  </EngineSound>
);
```

`data` is what `readFlightData` of `@aeronautic/flight-model` reads from a `.flight` file. The gear and the flaps follow the
flight (`gear`, `flaps`), or the props of those names, 0 to 1. `open` takes the names the states were captured by. Without
a `shape` it is a light fighter's; by hand it is a list, such as
`[{ kind: "wheels", count: 4, diameterMeters: 1.2, with: "gear" }]`. It is one source: never one a wheel. Without React
it is the `airflow` option, or `sound.addAirflow({ … })`, whose `gear`, `flaps` and `open` can be written.

### The sonic boom

```tsx
import {
  EngineSound,
  EngineSoundBoom,
  EngineSoundNozzle,
} from "@aeronautic/engine-sound/react";

export const SupersonicSound = ({
  shake,
}: {
  shake: (pascals: number) => void;
}) => (
  <EngineSound>
    <EngineSoundNozzle position={[-0.75, 0, 7]} />
    <EngineSoundNozzle position={[0.75, 0, 7]} />
    <EngineSoundBoom
      lengthMeters={19}
      crossSectionSquareMeters={4}
      massKilograms={20_000}
      onBoom={({ overpressurePascals }) => shake(overpressurePascals)}
    />
  </EngineSound>
);
```

It plays by itself as the shock cone of an aircraft faster than sound goes by the camera: never trigger it. `onBoom` is
for what else it does, such as a camera shake. Without React it is the `boom` option, or `sound.setBoom({ … })`. On a
globe, where up is not +Y, give `worldUp`.

With a `.flight` file from the `flight-capture` command, pass `shape={data.boom}`, `data` being what `readFlightData` of
`@aeronautic/flight-model` reads. It replaces `lengthMeters` and `crossSectionSquareMeters`, and the boom then has each of
the aircraft's own shocks. Still give `massKilograms`. A file older than version 3 has `boom: null`: capture it again.

### Loudness

`volume` is everything. `fullScaleDecibels` (140) is how loud a sound plays at the speakers' full scale: lower it to
bring up what is far or idling. `adaptation` (0.5) takes out that share of the difference between loud and faint.

### Say when it plays

```tsx
import { useEngineSound } from "@aeronautic/engine-sound/react";
import { useEffect } from "react";

// A child of <EngineSound>: false until the first click
export const TellThePage = ({ tell }: { tell: (on: boolean) => void }) => {
  const isPlaying = useEngineSound((sound) => sound.isPlaying);

  useEffect(() => tell(isPlaying), [tell, isPlaying]);

  return null;
};
```

`useEngineSound()` is the class: `soundPressureDecibels` and `delaySeconds` are read from it, in a frame.

### Pausing

`<EffectClock timeScale={0}>` from `@aeronautic/core/react` silences it and holds every effect. `timeScale={0}` on
`<EngineSound>` silences this one alone. Without React, call `update(0)`.

### An aircraft put somewhere new

```tsx
import { useEngineSound } from "@aeronautic/engine-sound/react";
import { useEffect } from "react";

// A child of <EngineSound>: a new spawn has no path to hear
export const ResetOnSpawn = ({ spawn }: { spawn: number }) => {
  const reset = useEngineSound((sound) => sound.reset);

  useEffect(() => reset(), [reset, spawn]);

  return null;
};
```

### Without React

```ts
import { EngineSound } from "@aeronautic/engine-sound";
import { AudioListener, type Camera, type Object3D } from "three";

export const addEngineSound = (camera: Camera, jet: Object3D) => {
  const listener = new AudioListener();

  camera.add(listener);

  const sound = new EngineSound({
    object: jet,
    listener,
    nozzles: [{ at: [0, 0, 7] }],
  });

  addEventListener("pointerdown", () => void sound.resume(), { once: true });

  // Call sound.update(deltaSeconds) once a frame, and sound.dispose() at the end
  return sound;
};
```

## Common Mistakes

- **Silent until something is clicked.** Every browser does that: tell the user, don't work round it.
- **Delaying the sound, or shifting its pitch, in the app too.** It is already late and shifted, by the real distance.
- **A scene not in metres.** The delay, the pitch and the level all come from the distance.
- **The airspeed left at 0 on an aircraft the scene holds still.** Then it is parked: give the airspeed, or a flight.
- **Raising `volume` to hear an engine far off.** Lower `fullScaleDecibels`, or the near ones clip.
- **A helicopter that sounds faint.** It is some 30 dB under a jet: give its `<EngineSound>` a `fullScaleDecibels` of 115.
- **Turns a minute given as `rotorSpeedRadiansPerSecond`.** Multiply them by 2π / 60.
- **Remounting it on a throttle change.** `throttle` can change every frame, as a prop or through the flight.
- **No sonic boom.** Children replace the default parts: add `<EngineSoundBoom />`. There is none for a camera that flies
  along, nor on the ground under a high aircraft slower than about Mach 1.15, whose shock bends back up.

- **No wind in a flyby.** Children replace the default parts, and the default has none: add `<EngineSoundAirflow />`. At
  power the engines cover it: take the throttle back.
- **A bay that opens in silence.** Its name in `open` must be the one it was captured by: read `with` in `data.airflow`.

## Completion

- After a click, the throttle is heard: a whine and a rumble at 0, a roar at 1, crackle at 1.1 from behind.
- As the aircraft goes by, the sound comes after it and its pitch falls.
- `sound.soundPressureDecibels` reads about 145 at 25 m in reheat, off the tail.
