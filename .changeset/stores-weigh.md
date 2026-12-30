---
"@aeronautic/flight-model": minor
---

Stores weigh. Give a state in `states.json` a `massKilograms`, and what `carry` puts on the aircraft adds its weight where it hangs, moves the centre of mass and slows the roll. `read("mass")` includes it. The file also has what the wing's camber and twist lift with the nose level, and past Mach 1.2 an aircraft with a wide body lifts up to a tenth less, as measured. Past 15° of angle of attack a wide sideslip rolls the aircraft harder, as measured, and that needs no new file. For the rest, capture your aircraft again with `flight-capture`. Files made before still read, and their stores weigh nothing. A `CapturedAddition` that you write by hand now needs `massKilograms` and `massAtMeters`.
