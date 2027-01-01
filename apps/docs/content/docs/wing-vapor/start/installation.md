---
title: Installation
description: "Install the package and its peer dependencies."
---

## From npm

```bash
pnpm add @aeronautic/wing-vapor@beta @aeronautic/core@beta three@~0.188
```

For the React component, add React Three Fiber too, if you don't have it yet:

```bash
pnpm add @react-three/fiber react react-dom
```

| peer                 | version  | needed for                     |
| -------------------- | -------- | ------------------------------ |
| `@aeronautic/core`   | 1.0 beta | everything: the flight and air |
| `three`              | 0.188.x  | everything                     |
| `react`              | 19       | `@aeronautic/wing-vapor/react` |
| `@react-three/fiber` | 9 or 10  | `@aeronautic/wing-vapor/react` |

They are the same as `@aeronautic/afterburner`'s, so the two install side by
side.

## Entry points

| import                           | what's in it                                                                     |
| -------------------------------- | -------------------------------------------------------------------------------- |
| `@aeronautic/wing-vapor/react`   | `<WingVapor>` and its types.                                                     |
| `@aeronautic/wing-vapor`         | The plain three.js class, the capture, the quality presets, defaults and types.  |
| `@aeronautic/wing-vapor/physics` | The condensation, the pressure field, and the angle of attack that pulls a load. |
| `@aeronautic/wing-vapor/nodes`   | The vapor field and material in TSL, for a material of your own.                 |

The renderer must be three's `WebGPURenderer`. `webgpuGl()` from
`@aeronautic/core/react` makes one for `<Canvas gl>`, or for `<Canvas renderer>`
on React Three Fiber 10.

Next, [put vapor on a wing](../quick-start/).
