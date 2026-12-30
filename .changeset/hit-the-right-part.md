---
"@aeronautic/damage": minor
---

Which part of an aircraft is hit, so that damage lands on the right system: `readHitMap` reads the `.hitmap` file that the repository's new `hit-map-capture` command writes from a model. `trace` finds the first part a round reaches and, from there, what is behind it. `burst` says how many of a missile's fragments reach each part, as deep behind the skin as `depthMeters` lets them, and `exposedSquareMeters` how much of each part is seen from a direction. The Rust reader gives the same hits, for a server.
