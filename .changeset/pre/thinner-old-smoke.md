---
"@aeronautic/contrails": minor
---

Missiles' smoke costs less to draw as it ages: smoke older than 6 s is drawn with fewer, bigger puffs, down to a quarter as many, so trails cover the screen over themselves less. `quality={{ thinningAfterSeconds }}` sets when, and `Infinity`, as `ultra` has, keeps every puff.
