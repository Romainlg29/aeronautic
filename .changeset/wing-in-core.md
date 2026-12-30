---
"@aeronautic/core": minor
"@aeronautic/flight-model": minor
"@aeronautic/wing-vapor": minor
---

`@aeronautic/flight-model` no longer needs `@aeronautic/wing-vapor`: uninstall it if you draw no vapor. The code that measures a wing and works out its lift is in `@aeronautic/core` now, which exports `measureAirframe`, `liftCoefficient`, `trapezoidShape` and the rest. `@aeronautic/wing-vapor` still exports them, so imports don't change.
