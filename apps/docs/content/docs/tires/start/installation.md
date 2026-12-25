---
title: Installation
description: "Install the package and its peer dependencies."
---

## From npm

```bash
pnpm add @aeronautic/tires@beta @aeronautic/core@beta three@~0.187
```

For the React component, add React Three Fiber too, if you don't have it yet:

```bash
pnpm add @react-three/fiber react react-dom
```

| peer                 | version  | needed for                     |
| -------------------- | -------- | ------------------------------ |
| `@aeronautic/core`   | 1.0 beta | everything: the flight and air |
| `three`              | 0.187.x  | everything                     |
| `react`              | 19       | `@aeronautic/tires/react`      |
| `@react-three/fiber` | 9 or 10  | `@aeronautic/tires/react`      |

## Entry points

| import                      | what's in it                                                                |
| --------------------------- | --------------------------------------------------------------------------- |
| `@aeronautic/tires/react`   | `<Tires>`, `<Tire>`, `useTires` and its types.                              |
| `@aeronautic/tires`         | The plain three.js class, the quality presets, defaults and types.          |
| `@aeronautic/tires/physics` | The spin-up, the rubber worn, hydroplaning, the water thrown and the puffs. |

The renderer must be three's `WebGPURenderer`. `webgpuGl()` from
`@aeronautic/core/react` makes one for `<Canvas gl>`, or for `<Canvas renderer>`
on React Three Fiber 10.

Next, [put tires on an aircraft](../quick-start/).
