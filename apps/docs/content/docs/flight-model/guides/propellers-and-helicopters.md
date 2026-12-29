---
title: Propellers and helicopters
description: "Give an aircraft a propeller, or fly a helicopter, and draw and hear the blades as they turn."
---

## An aircraft behind a propeller

Give `propellers` in place of `engines`, or beside them:

```tsx
const aircraft = createAircraft(model, {
  massKilograms: 1300,
  propellers: [
    {
      at: nodes.Propeller,
      radiusMeters: 1.04,
      blades: 2,
      maxPowerWatts: 172_000,
      rotorSpeedRadiansPerSecond: 251, // 2400 turns a minute
    },
  ],
});
```

Up to four. The throttle is the engine's. Its power becomes a pull through the
blades: strong standing still, and weaker the faster you go. The engine's torque
rolls the aircraft the other way, and with no fuel the propeller drags as the
wind turns it.

- **`bladePitchRadians`**: by default a governor moves the blades between 0.24
  and 0.85 to hold the speed. One number is a fixed propeller, which turns
  slower on the ground than in the air.
- **`turns`**: which way its top goes, seen from behind. Two engines that turn
  opposite ways cancel each other's roll.
- **`ratedAltitudeMeters`**: how high a blown engine keeps its power. Without it
  the thinner air takes from it at once.
- **`limits`**: the defaults are a fighter's. A light aircraft's are about
  `{ maxLoadFactor: 3.8, minLoadFactor: -1.5, maxAngleOfAttackRadians: 0.26, rollRateRadiansPerSecond: 1 }`.

The engine is a piston one. For a turboprop give its shaft power, its
`fuelKilogramsPerJoule` of about 1e-7, and a `ratedAltitudeMeters` for one that
is flat rated.

## A helicopter

`createHelicopter` takes numbers and measures nothing: the rotors, the mass and
the power.

```tsx
const helicopter = createHelicopter({
  massKilograms: 7500,
  centreOfMass: [0, 1.7, 0], // of a model that stands on its origin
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
    { at: [-1.35, 0.35, -1.6] },
    { at: [1.35, 0.35, -1.6] },
    { at: [0, 0.25, 8] },
  ],
});
```

If nodes of the model say where the rotors are, give the model too:
`createHelicopter(options, model)`. It flies in the same `<FlightModel>` as any
aircraft, from the same controls:

| Control    | What it does                                                   |
| ---------- | -------------------------------------------------------------- |
| `throttle` | the lever, 0 to 1: how much the rotor lifts. About half hovers |
| `pitch`    | the nose's angle. Forward, -1, is 26° down, and it speeds up   |
| `roll`     | the bank. Over 20 m/s it turns with it                         |
| `yaw`      | the pedals: how fast it turns on the spot                      |

Let go of the stick and it levels, and stops if it was slow. The `limits` set the
greatest angles and turn. `control: "direct"` takes that help away: the stick
then tilts the rotor's disc itself, and you have to balance it.

The engines hold the rotor's speed while they have the power. If they don't, or
run out of `fuelKilograms`, it slows down. Lower the lever at once and the air
coming up keeps it turning, down to the ground.

## Draw and hear the blades

`writeBlades` writes what a propeller does, by the names
[`<Rotor>`](../../../rotor/start/introduction/) and
[`<EngineSoundPropeller>`](../../../engine-sound/start/introduction/) take. A
helicopter's main rotor is 0 and its tail's 1:

```tsx
const blades = useRef({
  rotorSpeedRadiansPerSecond: 0,
  thrustNewtons: 0,
  shaftPowerWatts: 0,
});

useFrame(() => model.current?.writeBlades(blades.current, 0));

<EngineSoundPropeller
  position={[0, 0, -2.45]}
  radiusMeters={1.04}
  blades={2}
  rotorSpeedRadiansPerSecond={() => blades.current.rotorSpeedRadiansPerSecond}
  thrustNewtons={() => blades.current.thrustNewtons}
  shaftPowerWatts={() => blades.current.shaftPowerWatts}
/>;
```

`<Rotor>` works its drawing out when its settings change, so hand it those only
when they have moved by something you can see, as the source of
[Fly a propeller aircraft](../../examples/fly-a-propeller-aircraft/) does.
