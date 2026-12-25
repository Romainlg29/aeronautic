---
title: Installation
description: "Install the package and its peer dependencies."
---

## From npm

```bash
pnpm add @aeronautic/gunfire@beta @aeronautic/core@beta three@~0.187
```

For the React components, add React Three Fiber too, if you don't have it yet:

```bash
pnpm add @react-three/fiber react react-dom
```

| peer                 | version  | needed for                            |
| -------------------- | -------- | ------------------------------------- |
| `@aeronautic/core`   | 1.0 beta | everything: the flight, air and glare |
| `three`              | 0.187.x  | everything                            |
| `react`              | 19       | `@aeronautic/gunfire/react`           |
| `@react-three/fiber` | 9 or 10  | `@aeronautic/gunfire/react`           |

## Entry points

| import                      | what's in it                                                        |
| --------------------------- | ------------------------------------------------------------------- |
| `@aeronautic/gunfire/react` | `<Gunfire>`, `<GunfireMuzzle>`, `useGunfire` and their types.       |
| `@aeronautic/gunfire`       | The plain three.js class, the quality presets, the defaults, types. |

The renderer must be three's `WebGPURenderer`. `webgpuGl()` from
`@aeronautic/core/react` makes one for `<Canvas gl>`, or for `<Canvas renderer>`
on React Three Fiber 10.

Next, [fire a burst](../quick-start/).
