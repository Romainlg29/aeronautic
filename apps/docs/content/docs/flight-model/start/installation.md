---
title: Installation
description: "Install the package and its peer dependencies."
---

```bash
pnpm add @aeronautic/flight-model@beta @aeronautic/wing-vapor@beta @aeronautic/core@beta three@~0.187
```

For the React component, add React Three Fiber too:

```bash
pnpm add @react-three/fiber react react-dom
```

`@aeronautic/wing-vapor` measures the wing, and its lift below the speed of
sound is the flight model's too, so the vapour and the flight agree. You don't
have to draw any vapour.

| import                            | what's in it                                                   |
| --------------------------------- | -------------------------------------------------------------- |
| `@aeronautic/flight-model/react`  | `<FlightModel>` and its types.                                 |
| `@aeronautic/flight-model`        | The aircraft, the class that flies it, and an engine's thrust. |
| `@aeronautic/flight-model/worker` | What a worker's file imports. Nothing else goes in there.      |

Next, [fly something](../quick-start/).
