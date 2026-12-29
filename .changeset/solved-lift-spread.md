---
"@aeronautic/wing-vapor": minor
"@aeronautic/flight-model": minor
---

The vapor and the sea spray sit where the wing really carries its lift, the elevons' and the flaps' included: `flight-capture` now writes it to the `.flight` file, `capturedLift(data).spread` reads it, and `<WingVapor>` takes `pitch`, `roll` and `flaps`, from the flight if it has one. Older `.flight` files still fly the same, with the spread estimated as before: capture the model again to have it.
