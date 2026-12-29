---
"@aeronautic/flight-model": minor
---

An aircraft can now stand, roll, brake, take off and land. Give it `wheels`, and give the model `groundY`, a height or a function of your terrain. `brake` is a new control, `place({ isOnGround: true })` stands it on its wheels, `groundFriction` wets the runway, and `writeWheel` tells a `<Tire>` of `@aeronautic/tires` when it touches and how hard. The wing lifts more and drags less near the ground. With the gear down the fly-by-wire asks for 2 g at most, and it no longer nods at landing speeds.
