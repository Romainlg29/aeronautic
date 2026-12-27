---
title: The engines
description: "Which engine it is, how hard it runs, and what to change."
---

Each `<EngineSoundNozzle>` starts from a preset:

| preset     | what it is                                                 |
| ---------- | ---------------------------------------------------------- |
| `fighter`  | A fighter's low-bypass turbofan, with reheat. The default. |
| `airliner` | A narrow-body airliner's high-bypass turbofan.             |
| `rocket`   | A kerosene rocket. It has no fan and breathes no air.      |

```tsx
<EngineSound>
  <EngineSoundNozzle preset="airliner" position={[-5.7, -1, 0]} />
  <EngineSoundNozzle preset="airliner" position={[5.7, -1, 0]} />
</EngineSound>
```

Any of the engine's numbers is a prop, over its preset:

- **`nozzleRadiusMeters`**: the exit's radius at full power. A bigger jet is
  louder and deeper.
- **`exitMach`**, **`pressureRatio`**, **`exitTemperatureKelvin`**,
  **`dryTemperatureKelvin`**, **`gamma`** and **`molarMassGramsPerMole`**: the
  exhaust. They have the afterburner's names, so one object of params can go to
  both. The further `pressureRatio` is from one, the louder the shocks.
- **`fanBlades`**, **`fanStages`**, **`fanDiameterMeters`** and
  **`fanRevolutionsPerMinute`**: the fan. The blades times the turns a second is
  the pitch of the whine. No blades is no fan.

## The throttle

By default an engine runs at the flight's throttle, or at that of the
`<AirframeEngine>` round it. Give a number to set one engine apart, or a function
that reads it from the flight every frame:

```tsx
<EngineSoundNozzle throttle={0.3} position={[-0.75, 0, 7]} />
<EngineSoundNozzle
  throttle={(flight) => Math.min(flight.throttle, 1)}
  position={[0.75, 0, 7]}
/>
```

A change is heard once it has crossed the distance to the camera. The engine
follows the throttle at once: give it one that takes its time, as the flight
model's does.

`on={false}` shuts an engine down.
