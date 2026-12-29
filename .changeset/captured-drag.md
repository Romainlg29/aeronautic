---
"@aeronautic/contrails": minor
"@aeronautic/flight-model": minor
---

`<Contrails drag>` takes the drag that `flight-capture` worked out, from the new `capturedDrag(data)`, in place of `liftToDrag`: the trail is thicker in a turn and past the speed of sound, as the engines work harder. Left out, the drag is estimated as before.
