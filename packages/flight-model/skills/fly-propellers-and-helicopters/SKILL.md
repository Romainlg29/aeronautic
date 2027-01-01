---
name: fly-propellers-and-helicopters
description: >
  Use when a three.js or React Three Fiber app needs a propeller aircraft or a helicopter that flies by physics: a
  propeller's pull, torque and governor, a helicopter's lever, stick, pedals, hover and autorotation, or its blades drawn
  and heard at the speed they are flown; or when one will not take off, drifts, or loses its rotor's speed.
metadata:
  purpose: "Documents blades in @aeronautic/flight-model: propellers on createAircraft, createHelicopter, what the pilot's input does to a helicopter, and writeBlades for <Rotor> and the engine sound."
  type: framework
  framework: "react"
  library: "@aeronautic/flight-model"
  library_version: "1.0.0-beta.4"
sources:
  - "Romainlg29/aeronautic:packages/flight-model/src/aircraftOptions.ts"
  - "Romainlg29/aeronautic:packages/flight-model/src/helicopterOptions.ts"
  - "Romainlg29/aeronautic:packages/flight-model/src/helicopter.ts"
  - "Romainlg29/aeronautic:packages/flight-model/src/step/holdAttitude.ts"
  - "Romainlg29/aeronautic:packages/flight-model/src/FlightModel.ts"
requires:
  - "@aeronautic/flight-model#fly-an-aircraft"
---

# Fly propellers and helicopters

Both fly in the `<FlightModel>` of any aircraft, from the same `input`. Only how the aircraft is made differs.

## Setup

### A propeller aircraft

```tsx
import { createAircraft } from "@aeronautic/flight-model";
import type { Object3D } from "three";

// Measures the model: once, not in a render
export const makeLightAircraft = (model: Object3D) =>
  createAircraft(model, {
    massKilograms: 1300,
    propellers: [
      {
        at: [0, 0, -2.45],
        radiusMeters: 1.04,
        blades: 2,
        maxPowerWatts: 172_000,
        rotorSpeedRadiansPerSecond: 251,
      },
    ],
    limits: {
      maxLoadFactor: 3.8,
      minLoadFactor: -1.5,
      maxAngleOfAttackRadians: 0.26,
      rollRateRadiansPerSecond: 1,
    },
  });
```

Leave the model's own propeller out of what is measured, with `filter`, or its disc counts as a surface.

### A helicopter

```tsx
import { createHelicopter } from "@aeronautic/flight-model";
import { FlightModel } from "@aeronautic/flight-model/react";
import type { Object3D } from "three";

// A UH-60, its origin on the ground under its mass
const helicopter = createHelicopter({
  massKilograms: 7500,
  centreOfMass: [0, 1.7, 0],
  maxPowerWatts: 2_100_000,
  rotor: {
    at: [0, 3.8, 0],
    radiusMeters: 8.18,
    blades: 4,
    chordMeters: 0.53,
    rotorSpeedRadiansPerSecond: 27,
  },
  tailRotor: {
    at: [0.35, 3.9, 9.8],
    radiusMeters: 1.68,
    blades: 4,
    chordMeters: 0.25,
    rotorSpeedRadiansPerSecond: 124,
  },
  wheels: [
    { at: [-1.35, 0.35, -1.6], hasBrake: true },
    { at: [1.35, 0.35, -1.6], hasBrake: true },
    { at: [0, 0.25, 8] },
  ],
});

declare const pilot: {
  throttle: number;
  pitch: number;
  roll: number;
  yaw: number;
};

export const Flown = ({ model }: { model: Object3D }) => (
  <FlightModel
    aircraft={helicopter}
    groundY={0}
    initialPlacement={{ isOnGround: true }}
    input={() => pilot}
  >
    <primitive object={model} />
  </FlightModel>
);
```

It measures nothing, so it needs every number. Nodes of the model do for `at`, with the model as the second argument.

## Core Patterns

### Fly a helicopter

`throttle` is the lever, 0 to 1: about half hovers, more climbs. `pitch` and `roll` ask for angles, up to
`limits.pitchRadians` and `limits.bankRadians`, and `yaw` for a turn on the spot. Below 8 m/s it stops when the stick is let
go. Over 20 m/s it turns with its bank. `control: "direct"` has the stick tilt the disc and holds nothing.

### Draw and hear the blades

`writeBlades(target, index)` writes `rotorSpeedRadiansPerSecond`, `bladePitchRadians`, `thrustNewtons` and `shaftPowerWatts`.
A helicopter's main rotor is 0 and its tail rotor 1.

```tsx
import {
  EngineSound,
  EngineSoundPropeller,
} from "@aeronautic/engine-sound/react";
import type { FlightModelHandle } from "@aeronautic/flight-model/react";
import { useFrame } from "@react-three/fiber";
import { type RefObject, useRef } from "react";

// A child of <FlightModel>
export const PropellerSound = ({
  model,
}: {
  model: RefObject<FlightModelHandle | null>;
}) => {
  const blades = useRef({
    rotorSpeedRadiansPerSecond: 0,
    thrustNewtons: 0,
    shaftPowerWatts: 0,
  });

  useFrame(() => model.current?.writeBlades(blades.current, 0));

  return (
    <EngineSound>
      <EngineSoundPropeller
        position={[0, 0, -2.45]}
        radiusMeters={1.04}
        blades={2}
        rotorSpeedRadiansPerSecond={() =>
          blades.current.rotorSpeedRadiansPerSecond
        }
        thrustNewtons={() => blades.current.thrustNewtons}
        shaftPowerWatts={() => blades.current.shaftPowerWatts}
      />
    </EngineSound>
  );
};
```

For `<Rotor>` of `@aeronautic/rotor`, call its ref's `setSettings({ ...rotor.settings, … })` with the same names, and only when
they have changed by something seen: it works its drawing out again.

### A fixed propeller, a blown engine, two engines

`bladePitchRadians: 0.33` is fixed, where two numbers are a governor's range. `ratedAltitudeMeters` is how high the engine keeps
its power. `turns: "left"` on one of two engines cancels their torque. Up to four propellers.

### An engine that fails

Give `fuelKilograms` and place it with `fuelKilograms: 0`. A propeller then drags. A helicopter's rotor slows within two seconds
unless the lever goes down, and turns by itself in the descent.

## Common Mistakes

- **Turns a minute given as `rotorSpeedRadiansPerSecond`.** Multiply them by 2π / 60.
- **The lever slammed up and down.** It is not a jet's throttle: move it by a few hundredths round the hover.
- **It will not lift.** Too little `maxPowerWatts`, or too few, narrow or slow blades for the mass: read
  `writeBlades(…).rotorSpeedRadiansPerSecond`, which sinks when the power is short.
- **It pitches or rolls away.** The rotor must be over the mass: check `centreOfMass` and the hub's `at` in the model's frame.
- **A light aircraft that rolls like a fighter.** The default `limits` are a fighter's.

## Completion

- Brakes on and all the throttle, the propeller reaches its speed. Its thrust falls as the aircraft speeds up.
- The helicopter hovers hands off for 20 s within a few metres.
