---
title: Installation
description: "Install the package and its peer dependencies."
---

## From npm

```bash
pnpm add @aeronautic/rotor@beta @aeronautic/core@beta three@~0.187
```

For the React component, add React Three Fiber too, if you don't have it yet:

```bash
pnpm add @react-three/fiber react react-dom
```

| peer                 | version  | needed for                     |
| -------------------- | -------- | ------------------------------ |
| `@aeronautic/core`   | 1.0 beta | everything: the flight and air |
| `three`              | 0.187.x  | everything                     |
| `react`              | 19       | `@aeronautic/rotor/react`      |
| `@react-three/fiber` | 9 or 10  | `@aeronautic/rotor/react`      |

## Entry points

| import                      | what's in it                                                               |
| --------------------------- | -------------------------------------------------------------------------- |
| `@aeronautic/rotor/react`   | `<Rotor>`, its parts, its hook and their types.                            |
| `@aeronautic/rotor`         | The plain three.js class, the surfaces, the quality presets, the defaults. |
| `@aeronautic/rotor/physics` | The downwash, what it lifts, the vortices and the shutter.                 |

The renderer must be three's `WebGPURenderer`. `webgpuGl()` from
`@aeronautic/core/react` makes one for `<Canvas gl>`, or for `<Canvas renderer>`
on React Three Fiber 10.

Next, [put a rotor on a helicopter](../quick-start/).
