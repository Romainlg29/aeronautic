---
"@aeronautic/wing-vapor": minor
"@aeronautic/flight-model": minor
---

The vapor can fly the lift that `flight-capture` worked out: `capturedLift(data)` reads it from a `.flight` file, and `<WingVaporCapture lift>`, the `lift` option or `setLift` take it. Left out, the lift is estimated as before.
