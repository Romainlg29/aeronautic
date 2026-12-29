---
"@aeronautic/flight-model": minor
"@aeronautic/core": patch
---

Fly propeller aircraft and helicopters. `propellers` on `createAircraft` are blades turned by an engine's power, with a governor, their torque and their drag once the engine is dead. `createHelicopter` makes a helicopter from its rotors, its mass and its power: the throttle is its lever, the stick asks for angles and the pedals for a turn. It hovers, flies off, stands on its wheels and comes down without its engines. `writeBlades` writes what the blades do for `<Rotor>` and the engine sound. An aircraft with propellers is now placed at 60 m/s when no speed is given.
