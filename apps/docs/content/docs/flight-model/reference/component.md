---
title: <FlightModel>
description: "The component, its props and its ref."
---

A `<group>` that flies. It takes every `<group>` prop but `position`,
`rotation` and `quaternion`, which it writes. Put it straight in the scene, or
under something that doesn't move.

| prop       | type                        | by default                      |
| ---------- | --------------------------- | ------------------------------- |
| `aircraft` | `Aircraft`                  | required. A new one starts over |
| `initial`  | `Placed`                    | at the origin, at 200 m/s       |
| `input`    | `() => Partial<PilotInput>` | none                            |
| `air`      | `Partial<Air>`              | a standard day, still           |
| `stepHz`   | `number`                    | 240                             |
| `worker`   | `() => Worker`              | the page's thread               |
| `paused`   | `boolean`                   | `false`                         |
| `flight`   | `Flight \| null`            | the nearest provider's          |
| `ref`      | `FlightModelHandle`         |                                 |

`initial`, `stepHz` and `worker` are read when it starts. The ref is the
[`Simulation`](../simulation/).

It flies in a frame callback at priority -2, the lowest first whichever
version of React Three Fiber is installed: before anything that reads the flight
at the usual priorities.
