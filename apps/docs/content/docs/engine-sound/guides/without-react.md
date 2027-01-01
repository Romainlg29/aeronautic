---
title: Without React
description: "The plain three.js class."
---

`EngineSound` from `@aeronautic/engine-sound` is what the component wraps. Give it
the aircraft and three's `AudioListener`, and call `update` once a frame:

```ts
import { EngineSound } from "@aeronautic/engine-sound";
import { AudioListener } from "three";

const listener = new AudioListener();

camera.add(listener);

const sound = new EngineSound({
  object: jet,
  listener,
  nozzles: [{ at: [-0.75, 0, 7] }, { at: [0.75, 0, 7] }],
  airspeedMetersPerSecond: 200,
});

// A browser plays nothing before a click
addEventListener("pointerdown", () => void sound.resume(), { once: true });

renderer.setAnimationLoop(() => {
  timer.update();
  sound.setSettings({ ...sound.settings, throttle });
  sound.update(timer.getDelta());
  renderer.render(scene, camera);
});

// When done
sound.dispose();
```

`setSettings` replaces them all: a setting left out goes back to its default.
With a `flight`, an instance of core's `Flight`, the throttle, the airspeed and the
air are read from it instead, and there is nothing to set.

`addNozzle` puts an engine on at any time. What it returns has its `on` and its
`throttle`, and takes it off:

```ts
const third = sound.addNozzle({ preset: "airliner", at: [0, 2, 8] });

third.throttle = 0.4;
third.on = false;
third.remove();
```

`addPropeller` and `addRotor` put on [blades](../propellers-and-rotors/). What each
returns has what they do, to change, and takes them off:

```ts
const propeller = sound.addPropeller({ at: [0, 0, -2], blades: 3 });

propeller.rotorSpeedRadiansPerSecond = 240;
propeller.remove();
```

`airflow` in the options, or `addAirflow`, puts on [the wind](../the-wind/). There is
none by default. How much is out is the flight's, or yours to change:

```ts
const wind = sound.addAirflow({ shape: data.airflow });

wind.gear = 1;
wind.open = { "bay open": 0.5 };
wind.remove();
```

`boom` in the options, or `setBoom` at any time, gives the aircraft its
[sonic boom](../the-sonic-boom/). There is none by default:

```ts
sound.setBoom({ lengthMeters: 19, massKilograms: 20_000 });
```
