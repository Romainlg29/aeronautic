---
"@aeronautic/flight-model": minor
---

A captured aircraft now flies with its leading-edge flaps, with the drag measured from its own landing gear, and with what it carries: `carry({ "bay open": 1 })`, or `carried` on `<FlightModel>`, adds the drag of stores, pylons and open bays that `flight-capture --states` measured. `FlightData` has new fields: `leadingEdgeFlapRadians`, `gear` and `additions`. Files captured before still load and fly as they did.
