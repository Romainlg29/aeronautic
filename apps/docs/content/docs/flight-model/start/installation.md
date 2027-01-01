---
title: Installation
description: "Install the package and its peer dependencies."
---

```bash
pnpm add @aeronautic/flight-model@beta @aeronautic/core@beta three@~0.188
```

For the React component, add React Three Fiber too:

```bash
pnpm add @react-three/fiber react react-dom
```

`@aeronautic/core` measures the wing and works out its lift below the speed of
sound. `@aeronautic/wing-vapor` draws its vapour from the same wing, so if you
add it, the vapour and the flight agree.

| import                            | what's in it                                                   |
| --------------------------------- | -------------------------------------------------------------- |
| `@aeronautic/flight-model/react`  | `<FlightModel>` and its types.                                 |
| `@aeronautic/flight-model`        | The aircraft, the class that flies it, and an engine's thrust. |
| `@aeronautic/flight-model/worker` | What a worker's file imports. Nothing else goes in there.      |

Next, [fly something](../quick-start/).
