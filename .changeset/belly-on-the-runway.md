---
"@aeronautic/flight-model": minor
---

An aircraft can now land on its belly, strike its tail and scrape its wing tips. Capture its model once with the new `collision-capture` command, read the 8 kB file with `readCollisionShape`, and give it as `collision` to `createAircraft`, `buildAircraft` or `createHelicopter`. The file has the wheels too, how far the nose comes up before the tail strikes, and convex hulls for a physics engine. `writeBody` says what hits the ground, where and how hard. Without `collision`, everything flies as before.
