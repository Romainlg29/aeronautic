---
"@aeronautic/engine-sound": minor
"@aeronautic/flight-model": minor
---

An aircraft's sonic boom can be worked out from its real shape: `readFlightData` gives it as `data.boom` from a `.flight` file captured again with `flight-capture`, and `<EngineSoundBoom shape>`, the `boom` option or `setBoom` take it. Up close each of its shocks is heard, and far off they merge into two. Without a shape, `lengthMeters` and `crossSectionSquareMeters` give much the same boom as before.
