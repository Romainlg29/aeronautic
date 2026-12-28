---
"@aeronautic/flight-model": minor
---

`readFlightData` reads how an aircraft flies from the 39 kB file that the new `flight-capture` command works out of its model ahead of time. Give it to `buildAircraft` in place of a measured shape. `Aircraft` has a new field, `captured`, which is `null` for a measured one.
