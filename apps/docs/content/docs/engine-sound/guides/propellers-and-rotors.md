---
title: Propellers and rotors
description: "The beat of the blades, and the rush of the air off them."
---

An `<EngineSoundPropeller>` or an `<EngineSoundRotor>` goes in `<EngineSound>` where
its hub is. Both play the blades: a beat each time one goes by, with its harmonics,
and the rush of the air off them. The engine that turns them is not heard.

## A helicopter

```tsx
// A UH-60's main rotor and its tail rotor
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
```

The names are those of [`<Rotor>`](../../../rotor/start/quick-start/), so the same
numbers go to both. `massKilograms` is what the rotor holds up at one g: the
flight's load factor multiplies it, so a hard turn is louder. `up` is the way it
lifts, to the side for a tail rotor.

The default is a UH-60's main rotor.

## A propeller

```tsx
// A light aircraft's, by the throttle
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
```

- **`rotorSpeedRadiansPerSecond`**: 100 turns a minute are 10.5. It sets the pitch,
  and most of the loudness.
- **`thrustNewtons`**: what it pulls with.
- **`shaftPowerWatts`**: what the engine gives it.
- **`forward`**: the way it pulls, by default -Z.

The default is a light aircraft's at full power. Two propellers on one aircraft turn
a hair apart, so they beat against each other.

## As it flies

A speed, a thrust or a power is a number or a function that reads it from the flight
every frame. A change of it, as of a throttle, is heard once it has crossed the
distance to the camera. At a speed of 0 the blades are silent.

## How loud

A helicopter fifty metres off is some 100 dB where a fighter is 135. Lower
`fullScaleDecibels` on its `<EngineSound>` to 115 or 120 to bring it up. See
[how loud](../how-loud/).

Without React, it is `propellers` and `rotors` in the options, or `addPropeller` and
`addRotor`: see [without React](../without-react/).

[How it is worked out](../../how-it-works/the-blades/).
