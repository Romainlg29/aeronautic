---
title: Installation
description: "Install the package and its peer dependencies."
---

## From npm

```bash
pnpm add @aeronautic/hud@beta @aeronautic/core@beta three@~0.187
```

For the React components, add React Three Fiber too, if you don't have it yet:

```bash
pnpm add @react-three/fiber react react-dom
```

## Entry points

| import                    | what's in it                                              |
| ------------------------- | --------------------------------------------------------- |
| `@aeronautic/hud/react`   | `<Hud>`, its symbols as components, and `useHud`.         |
| `@aeronautic/hud`         | The plain three.js class, the symbols, the pen, defaults. |
| `@aeronautic/hud/physics` | The airspeed a pitot tube reads.                          |

The renderer must be three's `WebGPURenderer`. `webgpuGl()` from
`@aeronautic/core/react` makes one for `<Canvas gl>`, or for `<Canvas renderer>`
on React Three Fiber 10.

Next, [put it in a cockpit](../quick-start/).
