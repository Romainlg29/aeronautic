---
title: Installation
description: "Install the package and its peer dependencies."
---

## From npm

```bash
pnpm add @aeronautic/damage@beta @aeronautic/core@beta three@~0.187
```

For the React components, add React Three Fiber too, if you don't have it yet:

```bash
pnpm add @react-three/fiber react react-dom
```

## Entry points

| import                     | what's in it                                                         |
| -------------------------- | -------------------------------------------------------------------- |
| `@aeronautic/damage/react` | `<Explosions>`, `<Damage>`, `<DamagePoint>` and their hooks.         |
| `@aeronautic/damage`       | The plain three.js classes, the quality presets, defaults and types. |

The renderer must be three's `WebGPURenderer`. `webgpuGl()` from
`@aeronautic/core/react` makes one for `<Canvas gl>`, or for `<Canvas renderer>`
on React Three Fiber 10.

Next, [blow something up](../quick-start/).
