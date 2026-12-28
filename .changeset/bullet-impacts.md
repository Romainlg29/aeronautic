---
"@aeronautic/gunfire": minor
---

Bullet impacts: `<BulletImpacts>`, `useBulletImpacts` and the `BulletImpacts` class draw sparks on metal, dust on soil and splashes on water, where your app says a round hit. `<Gunfire>` takes `stopRound`, to end the rounds that hit something, whether they glow or not: with `tracerEvery={0}` none does.

Tracers look like small bright points rather than glowing tubes: `tracerRadiusMeters` is now 0.012 by default, `tracerCandelas` 200 and `shutterSeconds` 1/250. Slowing the clock shortens their streaks, as a high-speed camera does.
