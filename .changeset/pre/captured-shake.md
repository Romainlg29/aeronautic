---
"@aeronautic/core": minor
"@aeronautic/wing-vapor": patch
---

`<CameraShake lift massKilograms>` shakes the camera by the lift that `flight-capture` worked out, from `capturedLift` in `@aeronautic/flight-model`: gusts grow with the wing's real slope at that speed and angle. Left out, it shakes as before. The `LiftTable` type is core's now, and wing-vapor still exports it.
