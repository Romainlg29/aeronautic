---
title: Simulation
description: "The class that flies them."
---

`new Simulation({ aircraft, air, stepHz, worker })`. `aircraft` is one or an
array. Every method takes which aircraft last, 0 by default.

| method                 | what it does                                |
| ---------------------- | ------------------------------------------- |
| `place(placed, index)` | Puts it somewhere, flying                   |
| `input(input, index)`  | Tells it what to do                         |
| `update(delta_s)`      | Flies them all on by a frame, up to 0.1 s   |
| `pose(object, index)`  | Puts a model where it is                    |
| `write(flight, index)` | Writes a core `Flight` from it              |
| `read(name, index)`    | One number: see below                       |
| `moments(index)`       | Its turning moments, and the nozzles' share |
| `dispose()`            | Ends the worker                             |

`air` can be written at any time. `tookMs` is how long the last frame took to
fly. `shared` says whether the worker's buffers are shared.

`read` takes `airspeed`, `angleOfAttack`, `sideslip`, `loadFactor`, `lift`,
`drag`, `thrust`, `fuelFlow` or `mach`, in SI units and radians. `thrust` is
net of the drag of slowing the air the engines take in.

## `Placed`

`position` (the model's origin), `airspeedMPerS`, `headingDeg`, `pitchDeg`,
`bankDeg` and `throttle`. It starts going where it points, still for the wind.
