---
"@aeronautic/core": major
"@aeronautic/flight-model": patch
"@aeronautic/engine-sound": patch
"@aeronautic/afterburner": patch
"@aeronautic/contrails": patch
"@aeronautic/countermeasures": patch
"@aeronautic/lights": patch
"@aeronautic/rotor": patch
"@aeronautic/wing-vapor": patch
---

The radar cross-section and infrared signature readers are in the new
`@aeronautic/signatures`, with the same names: import them from there instead of
`@aeronautic/core`. Core's `@internal` `propellerLoads` and `rotorLoads` are
gone into flight-model, their only user. The other packages now share with core
what they each had a copy of.
