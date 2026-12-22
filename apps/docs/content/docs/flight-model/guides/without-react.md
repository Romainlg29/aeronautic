---
title: Without React
description: "The same simulation in plain three.js."
---

```ts
import { create_aircraft, Simulation } from "@aeronautic/flight-model";

const aircraft = create_aircraft(model, { massKg: 12_000, engines });
const simulation = new Simulation({ aircraft });

simulation.place({ position: [0, 2000, 0], airspeedMPerS: 200 });

const frame = (delta_s: number) => {
  simulation.input({ throttle, pitch, roll, yaw });
  simulation.update(delta_s);
  simulation.pose(model);
  simulation.write(flight); // a core Flight, for the effects
};
```

`dispose()` ends the worker, if it has one.

`engine_thrust` gives one engine's thrust, fuel and exhaust speed in any air,
with nothing flying.
