---
title: Reading it
description: "Read the flight every frame for nothing, or in the UI a few times a second."
---

There are three ways to read a flight, from cheapest to dearest.

## In a frame, without rendering

`useFlightFrame` calls back every frame with the flight's values, as
`useFrame` does. Use it for anything that moves with the flight: a sound's
pitch, a gauge needle drawn in the scene. For the camera, there is
[a shake](../camera-shake/) already.

```tsx
useFlightFrame((flight) => {
  engineSound.playbackRate = 0.6 + flight.throttle * 0.4;
  needle.current.rotation.z = -flight.mach * Math.PI;
});
```

The second argument is the callback's priority, the lowest first. A tracked
flight is written at −1, so anything at 0 or later reads this frame's.

## By hand

`useFlight` with no selector gives the `Flight` itself. Its `values` is one object for its
whole life, written in place, so it can be held and read whenever:

```tsx
const flight = useFlight();
const values = flight.values;

useFrame(() => {
  if (values.mach > 1) {
    boom();
  }
});
```

Don't write to `values`. Write with `flight.set`, so the speeds and the air
that follow are worked out and the effects hear of it.

`flight.version` counts the writes. Remember the last one you read at, and you
can skip your own work when nothing changed, as the effects do.

## In the UI

`useFlight` with a selector renders when the selection changes:

```tsx
const Hud = () => {
  const mach = useFlight((v) => v.mach.toFixed(2), { maximumHertz: 10 });
  const altitude = useFlight((v) => Math.round(v.altitudeMeters / 10) * 10);

  return (
    <div>
      M {mach} · {altitude} m
    </div>
  );
};
```

- **`maximumHertz`** caps the renders a second. A value that moves every frame would
  otherwise render every frame: give it one. The last change in a gap is never
  dropped.
- **Round** what you select. A selection that does not change does not render,
  so rounding the altitude to 10 m renders when it crosses one.
- **`equal`** says whether two selections are the same. They are compared by
  value by default, so a selector can return an object.

`useFlight` needs a provider above it, and throws one line saying so when there
is none. For a HUD that sits outside the Canvas, see
[Round the HUD too](../one-flight/#round-the-hud-too).

For one on the cockpit's glass, with its horizon on the world's, see
[`@aeronautic/hud`](../../../hud/start/introduction/).

## What it knows

Beyond what is written, a flight works out:

| field                           | meaning                                                         |
| ------------------------------- | --------------------------------------------------------------- |
| `mach`                          | the flight Mach number                                          |
| `dynamicPressurePascals`        | ½ρV², in pascals                                                |
| `temperatureKelvin`             | the air's temperature, the day's offset included                |
| `pressurePascals`               | the air's pressure                                              |
| `pressureRatio`                 | the pressure as a share of sea level's                          |
| `densityKilogramsPerCubicMeter` | the moist air's density                                         |
| `densityRatio`                  | the density as a share of sea level's on a standard day (1.225) |
| `soundMetersPerSecond`          | the speed of sound                                              |
| `dewPointKelvin`                | where the air's vapour would condense                           |
| `ram`                           | the stagnation over static pressure an inlet recovers           |

`flight.air` is the whole moist air, with the vapour pressure and the mixing
ratio too. See [The atmosphere](../../reference/core/).

Next, [engines](../engines/).
