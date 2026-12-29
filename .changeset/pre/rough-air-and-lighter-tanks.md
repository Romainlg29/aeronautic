---
"@aeronautic/core": minor
"@aeronautic/flight-model": minor
---

Turbulence now moves the aircraft, and burning fuel makes it lighter. `gustMetersPerSecond` on the flight model is the same dial as on `<CameraShake>`: the gusts are written to the flight as `gustUpMetersPerSecond` and `gustRightMetersPerSecond`, and a `<CameraShake>` on that flight shakes by them. With `fuelKilograms` in the aircraft's options the engines burn it off and stop when it is gone, and `read("fuel")` and `read("mass")` say what is left.
