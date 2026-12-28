---
title: Flying it
description: "The controls, the control system, starting over and reading the numbers."
---

## The controls

`input` is called every frame. Return what has changed, or everything:

| control                     | range    | positive                             |
| --------------------------- | -------- | ------------------------------------ |
| `throttle`                  | 0 to 1.1 | 1 is military power, 1.1 full reheat |
| `pitch`, `roll`, `yaw`      | -1 to 1  | nose up, right wing down, nose right |
| `flaps`, `airbrake`, `gear` | 0 to 1   | out                                  |
| `brake`                     | 0 to 1   | on, for the wheels                   |

Or call the ref's `input()`, or `useFlightModel((state) => state.input)` in a
component inside it. Both keep what they were last told.

## Fly-by-wire, or direct

By default the stick asks for g and roll rate, and a control system moves the
surfaces and the nozzles for them. Let go, and it holds its path. It won't go
past `limits`. A fighter needs one: most have little stability of their own.

`control: "direct"` puts the stick straight on the surfaces. What it does then
is the shape's own doing, a good way to find out whether your centre of mass is
right.

## Starting over

```tsx
const model = useRef<FlightModelHandle>(null);

model.current?.place({
  position: [0, 3000, 0],
  airspeedMetersPerSecond: 180,
  headingDegrees: 90,
});
```

There is no ground until you give one: see [on the ground](../on-the-ground/).

## Reading it

Everything a HUD wants is in the shared flight. The forces are on the ref:

```tsx
model.current.read("lift"); // newtons; also drag, thrust, fuelFlow…
model.current.moments().nozzles; // newton metres: nose up, right, right wing down
```

## The day

`temperatureOffsetKelvin`, `windMetersPerSecond` and `seaLevelY` are props.
Changed while it flies, it flies in the new day: a gust is a
`windMetersPerSecond` that changes.
