---
title: Installation
description: "Install the package and its peers."
---

```bash
pnpm add @aeronautic/signatures@beta @aeronautic/core@beta three@~0.187
```

| peer               | version  | needed for |
| ------------------ | -------- | ---------- |
| `@aeronautic/core` | 1.0 beta | everything |
| `three`            | 0.187.x  | everything |

The readers were in `@aeronautic/core` up to `1.0.0-beta.4`. Coming from it,
change the import to `@aeronautic/signatures`: the names are the same.
