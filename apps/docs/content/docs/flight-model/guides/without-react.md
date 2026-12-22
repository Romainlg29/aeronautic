---
title: Without React
description: "The same simulation in plain three.js."
---

```ts
import { createAircraft, Simulation } from "@aeronautic/flight-model";

const aircraft = createAircraft(model, { massKilograms: 12_000, engines });
const simulation = new Simulation({ aircraft });

simulation.place({ position: [0, 2000, 0], airspeedMetersPerSecond: 200 });

const frame = (deltaSeconds: number) => {
  simulation.input({ throttle, pitch, roll, yaw });
  simulation.update(deltaSeconds);
  simulation.pose(model);
  simulation.write(flight); // a core Flight, for the effects
};
```

`dispose()` ends the worker, if it has one.

`engineThrust` gives one engine's thrust, fuel and exhaust speed in any air,
with nothing flying.
