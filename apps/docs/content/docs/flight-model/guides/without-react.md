---
title: Without React
description: "The same flight model in plain three.js."
---

```ts
import { createAircraft, FlightModel } from "@aeronautic/flight-model";

const aircraft = createAircraft(model, { massKilograms: 12_000, engines });
const flightModel = new FlightModel({ aircraft });

flightModel.place({ position: [0, 2000, 0], airspeedMetersPerSecond: 200 });

const frame = (deltaSeconds: number) => {
  flightModel.input({ throttle, pitch, roll, yaw });
  flightModel.update(deltaSeconds);
  flightModel.pose(model);
  flightModel.write(flight); // a core Flight, for the effects
};
```

`dispose()` ends the worker, if it has one.

`engineThrust` gives one engine's thrust, fuel and exhaust speed in any air,
with nothing flying.
