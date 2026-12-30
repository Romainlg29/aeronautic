---
title: Installation
description: "Install the package and its peer dependencies."
---

## From npm

```bash
pnpm add @aeronautic/engine-sound@beta @aeronautic/core@beta three@~0.187
```

For the React component, add React Three Fiber too, if you don't have it yet:

```bash
pnpm add @react-three/fiber react react-dom
```

| peer                 | version  | needed for                       |
| -------------------- | -------- | -------------------------------- |
| `@aeronautic/core`   | 1.0 beta | everything: the flight and air   |
| `three`              | 0.187.x  | everything                       |
| `react`              | 19       | `@aeronautic/engine-sound/react` |
| `@react-three/fiber` | 9 or 10  | `@aeronautic/engine-sound/react` |

## Entry points

| import                             | what's in it                                                                         |
| ---------------------------------- | ------------------------------------------------------------------------------------ |
| `@aeronautic/engine-sound/react`   | `<EngineSound>`, its parts such as `<EngineSoundNozzle>`, and `useEngineSound`.      |
| `@aeronautic/engine-sound`         | The plain three.js class, the engine presets, defaults and types.                    |
| `@aeronautic/engine-sound/physics` | The engine's cycle, its noise, the blades', the wind's, the boom, the air, the path. |

Next, [hear an aircraft](../quick-start/).
