# @aeronautic/engine-sound

[![npm](https://img.shields.io/npm/v/@aeronautic/engine-sound/beta)](https://www.npmjs.com/package/@aeronautic/engine-sound)
[![CI](https://github.com/Romainlg29/aeronautic/actions/workflows/ci.yml/badge.svg)](https://github.com/Romainlg29/aeronautic/actions/workflows/ci.yml)
[![MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

Physically based **engine sound** for [React Three Fiber](https://r3f.docs.pmnd.rs)
and three.js, made in Web Audio. No recordings, and nothing to load.

- **The roar**, by NASA's method for a jet's mixing noise: its level, its pitch
  and where it is loudest, from the nozzle, the throttle and the airspeed.
- **The crackle** of a fighter at full power, and **the shocks' hiss**.
- **The fan**: its whine, its hiss and the **buzz-saw** of supersonic blade
  tips, by Heidmann's method.
- **Propellers and helicopters' rotors**: the beat of the blades and the rush of
  the air off them, by NASA's and NACA's methods.
- **The wind on the airframe**: its wing, its flaps, its gear and its open bays,
  by the method of NASA's noise program, from a captured model or a list.
- **Late, from where it was**: the sound of each moment crosses the distance at
  the speed of sound. The pitch falls as the aircraft goes by, and ahead of a
  supersonic one there is silence.
- **The sonic boom**, as the shock wave goes by: from the aircraft's size, its
  weight, its speed and the distance, by Whitham's theory.
- **The air** takes the highs first (ISO 9613-1).

**[Docs](https://romainlg29.github.io/aeronautic/docs/engine-sound/start/introduction/)** ·
**[Live example: a fighter flying past](https://romainlg29.github.io/aeronautic/docs/engine-sound/examples/flying-past/)**

The docs have guides, the live example, the full reference and how the sound is
worked out. This README is the short version.

## Install

```bash
pnpm add @aeronautic/engine-sound@beta @aeronautic/core@beta three@~0.188
```

The same peer dependencies as the other packages: `@aeronautic/core`, `three`
0.188.x, plus `react` 19 and `@react-three/fiber` 9 (or 10) for
`@aeronautic/engine-sound/react`.

## Quick start

`<EngineSound>` is a group where the aircraft's reference point sits. Put it
inside the model, with a component for each engine:

```tsx
import { EngineSound, EngineSoundNozzle } from "@aeronautic/engine-sound/react";

export const Jet = ({ throttle }: { throttle: number }) => (
  <group>
    <JetModel />
    <EngineSound throttle={throttle}>
      <EngineSoundNozzle position={[-0.75, 0, 7]} />
      <EngineSoundNozzle position={[0.75, 0, 7]} />
    </EngineSound>
  </group>
);
```

It is heard from the canvas's camera, and starts with the page's first click or
key press, as browsers ask. Inside a `<FlightProvider>` from `@aeronautic/core`
the throttle, the airspeed and the air come from the shared flight. Inside an
`<AirframeEngine>` from `@aeronautic/controls` a nozzle sits on that engine and
runs at its throttle.

## The dials

`<EngineSound>` takes what the engines share:

- **`volume`**, **`fullScaleDecibels`** and **`adaptation`**: how a jet's range
  of 100 dB is brought down to a speaker's.
- **`throttle`**, **`airspeedMetersPerSecond`**, **`altitudeMeters`**,
  **`temperatureOffsetKelvin`** and **`relativeHumidity`**: the flight, when no
  provider gives it.
- **`timeScale`**: 0 pauses it, silent. `<EffectClock>` from core pauses it with
  every effect.
- **`listener`**: three's `AudioListener`, if not the camera's.

`<EngineSoundNozzle>` takes its `preset` (`fighter`, `airliner` or `rocket`),
its `throttle`, `on`, and any of the engine's numbers, which have the
afterburner's names.

`<EngineSoundPropeller>` and `<EngineSoundRotor>` are blades. Both take
**`radiusMeters`**, **`blades`**, **`chordMeters`** and
**`rotorSpeedRadiansPerSecond`**. A propeller also takes **`thrustNewtons`** and
**`shaftPowerWatts`**, and a rotor **`massKilograms`**. A speed, a thrust or a
power can be a function of the flight.

`<EngineSoundAirflow>` beside them is the wind on the airframe, heard in a flyby
at idle. It takes the aircraft's **`shape`**, the `airflow` that `readFlightData`
of `@aeronautic/flight-model` reads from a captured model, a light fighter's by
default. **`gear`** and **`flaps`** are the flight's unless given, and
**`open`** says how far the bays are: `{ "bay open": 1 }`.

`<EngineSoundBoom>` beside them is the airframe's sonic boom. It takes
**`lengthMeters`**, **`crossSectionSquareMeters`** and **`massKilograms`**, a
light fighter's by default, and calls **`onBoom`** as it is heard. In place of the
first two it takes the aircraft's real **`shape`**, the `boom` that
`readFlightData` of `@aeronautic/flight-model` reads from a captured model.

`useEngineSound()` inside gives the `EngineSound` class, with
`soundPressureDecibels` and `delaySeconds`, and
`useEngineSound((sound) => sound.isPlaying)` whether the browser lets it play.

### What it leaves out

- Echoes, off the ground or off buildings.
- The wind on slats, air brakes and stores.
- The inside of a cockpit or a cabin.
- The core compressor's own whine.
- The engine that turns a propeller or a rotor, and blade slap.

## Agent skills

The package ships `hear-the-engines` for coding agents, in `skills/`.
