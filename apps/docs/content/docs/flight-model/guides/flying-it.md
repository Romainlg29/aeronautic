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
Changed while it flies, it flies in the new day: the wind can
turn or drop as you like.

`gustMetersPerSecond` makes the air rough: 0.8 for light turbulence, 1.5 for
moderate and 2.3 for severe, as [`<CameraShake>`](../../../core/guides/camera-shake/)
has it. The gusts push the aircraft about, more of them sideways near the ground,
and its control system fights them. They are in the shared flight too, so a
`<CameraShake>` on the same flight shakes by these gusts instead of its own.
