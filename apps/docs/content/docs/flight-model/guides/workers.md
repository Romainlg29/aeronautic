---
title: Workers
description: "Fly many aircraft off the page's thread, when it is worth it, and shared memory."
---

Make a file of your own with one import, so that your bundler finds it:

```ts
// flight.worker.ts
import "@aeronautic/flight-model/worker";
```

```tsx
const createFlightWorker = () =>
  new Worker(new URL("./flight.worker.ts", import.meta.url), {
    type: "module",
  });

<FlightModel aircraft={aircraft} createWorker={createFlightWorker} />;
```

## When it is worth it

One aircraft takes about 0.06 ms of a 60 Hz frame, so on its own it doesn't
need a worker. A hundred take about 6 ms, over a third of the frame, and do.
(Measured in Node, on a server's CPU, the docs' fighter at 240 steps a second.)

A worker costs one frame of delay: what is drawn is what was asked for the
frame before.

For many, fly them together in one `FlightModel` class with one worker, not in a
`<FlightModel>` each:

```tsx
const squadron = new FlightModel({
  aircraft: Array(40).fill(aircraft),
  worker: createFlightWorker(),
});

// Before anything that reads the flight, on React Three Fiber 9 and 10
const order = useFrameOrder(-2);

useFrame((_, delta) => {
  squadron.update(delta);
  jets.forEach((jet, index) => squadron.pose(jet, index));
}, order);
```

`useFrameOrder` is from `@aeronautic/core/react`: the two versions of React Three
Fiber read a priority the opposite way.

## The buffers

The controls and the states are two `Float64Array`s. By default they are handed
over to the worker and back, never copied. On a page that is
[cross-origin isolated](https://developer.mozilla.org/en-US/docs/Web/API/Window/crossOriginIsolated)
they are in `SharedArrayBuffer`s and stay where they are. It picks by itself;
`flightModel.shared` says which. If the worker falls behind, the next frame
carries the time it missed.
