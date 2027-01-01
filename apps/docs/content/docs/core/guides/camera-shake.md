---
title: Camera shake
description: "Shake the camera with the air, the wing's buffet, and the jolts you give it."
---

`<CameraShake>` shakes the canvas's camera as its aircraft is shaken. Put it
inside the `<FlightProvider>`, and it reads the flight by itself:

```tsx
import { CameraShake, FlightProvider } from "@aeronautic/core/react";

<FlightProvider initialValues={{ airspeedMetersPerSecond: 220 }}>
  <Jet />
  <CameraShake gustMetersPerSecond={1.5} />
</FlightProvider>;
```

Three things shake it:

- **Gusts**, all the time in rough air. They grow with the airspeed and the
  air's density, and are felt more in a light aircraft.
- **Buffet**, once the angle of attack passes `buffetOnsetRadians`. It grows
  with the load factor, so a hard pull shakes and a slow stall trembles.
- **Jolts**, when you give them.

## Give it a jolt

A jolt is a change of the airframe's velocity, in metres per second: to the
camera's right, up and back. It can take some time, and is softer then. A
component inside `<CameraShake>` gives one with `useCameraShake`:

```tsx
import { useCameraShake } from "@aeronautic/core/react";

const Wheels = () => {
  const jolt = useCameraShake((shake) => shake.jolt);

  // Down at 1.5 m/s, the struts taking 0.15 s to stop it
  useTouchdown(() => jolt([0, 1.5, 0], 0.15));

  return null;
};

<CameraShake>
  <Wheels />
</CameraShake>;
```

From outside, use its `ref`: `shake.current.jolt([0.6, 0.2, 0.3])`.

For a gun or a blast, the change is the momentum over the aircraft's mass. A
20 mm round of 0.1 kg at 1,000 m/s pushes a 12 t fighter back by 0.008 m/s.

## Move the camera first

The shake is put on the camera just before the frame is drawn, and taken off
before anything can read it again, so orbit controls and chase cameras work as
they did. It must come after what moves the camera, or that writes over it.
Either:

- put the component that moves the camera inside `<CameraShake>`;
- or move the camera at a lower frame priority, as `-1`;
- or give `<CameraShake>` a higher `priority`, up to 0.

drei's controls already move at −1.

## What holds the camera

By default the camera is a seated pilot's head: it rocks at 4.9 Hz, and settles
in a few swings. For a camera bolted to the airframe, stiffen it:

```tsx
<CameraShake mountHertz={20} leverMeters={0.1} />
```

| prop                                 | default | what it is                                                       |
| ------------------------------------ | ------- | ---------------------------------------------------------------- |
| `gustMetersPerSecond`                | 0.8     | the gusts' root mean square: 0.8 light, 1.5 moderate, 2.3 severe |
| `wingLoadingKilogramsPerSquareMeter` | 400     | the aircraft's mass over its wing's area                         |
| `lift`                               | none    | what it lifts, from a `.flight` file, in place of the loading    |
| `massKilograms`                      | 20,000  | the aircraft's mass, read only with `lift`                       |
| `buffetOnsetRadians`                 | 10°     | where the buffet starts                                          |
| `buffetRatio`                        | 0.06    | how hard it shakes, as a share of the lift                       |
| `buffetHertz`                        | 10      | what it shakes at                                                |
| `mountHertz`                         | 4.9     | what the camera rocks at on its mount                            |
| `mountDampingRatio`                  | 0.44    | how soon that dies out                                           |
| `leverMeters`                        | 0.3     | from the lens to the point it turns about                        |
| `strength`                           | 1       | how much of it is shown                                          |
| `timeScale`                          | 1       | how fast it shakes, over `<EffectClock>`'s; 0 holds it           |

An aircraft flown by the [flight model](../../../flight-model/guides/flying-it/) in
rough air tells the flight its gusts, and they shake the camera in place of these.

## Your aircraft's own lift

By default the wing is a middling one, loaded at 400 kg/m². If you have a
[`.flight` file](../../../flight-model/guides/captured-aircraft/) of your
aircraft, give the shake the lift in it, and the aircraft's mass:

```tsx
import { capturedLift, readFlightData } from "@aeronautic/flight-model";

// Once, outside of any component
const lift = capturedLift(readFlightData(flightFile));

<CameraShake lift={lift} massKilograms={20_000} />;
```

A gust then shakes it as much as that wing takes from it, at its speed and angle
of attack: more near the speed of sound, less as it stalls. The docs' fighter
shakes a tenth harder than the default at 130 m/s, and a third harder at 300. The
[live example](../../examples/camera-shake/) switches between the two.
`wingLoadingKilogramsPerSquareMeter` is not read. Where the buffet starts and how
hard it shakes stay the settings above.

## For those who ask for less motion

Shaking a view makes some people ill. `strength={0}` turns it off, and leaves
the rest running:

```tsx
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

<CameraShake strength={calm ? 0 : 1} />;
```

## Without React

```ts
import { CameraShake } from "@aeronautic/core";

const shake = new CameraShake({ flight, gustMetersPerSecond: 1.5 });

renderer.setAnimationLoop(() => {
  shake.restore(); // the camera as you left it
  controls.update();
  shake.update(clock.getDelta());
  shake.apply(camera);
  renderer.render(scene, camera);
});
```

What it leaves out: engine vibration, which is too fast to move a seated head by
an amount you would see, and the pull itself, which presses a pilot down but
does not shake them. Where the numbers come from is in
[the design notes](https://github.com/Romainlg29/aeronautic/blob/main/docs/design/core.md).
