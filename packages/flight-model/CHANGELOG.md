# @aeronautic/flight-model

## 1.0.0-beta.4

### Minor Changes

- An aircraft can now land on its belly, strike its tail and scrape its wing tips. Capture its model once with the new `collision-capture` command, read the 8 kB file with `readCollisionShape`, and give it as `collision` to `createAircraft`, `buildAircraft` or `createHelicopter`. The file has the wheels too, how far the nose comes up before the tail strikes, and convex hulls for a physics engine. `writeBody` says what hits the ground, where and how hard. Without `collision`, everything flies as before. ([#126](https://github.com/Romainlg29/aeronautic/pull/126))
- An aircraft's sonic boom can be worked out from its real shape: `readFlightData` gives it as `data.boom` from a `.flight` file captured again with `flight-capture`, and `<EngineSoundBoom shape>`, the `boom` option or `setBoom` take it. Up close each of its shocks is heard, and far off they merge into two. Without a shape, `lengthMeters` and `crossSectionSquareMeters` give much the same boom as before. ([#108](https://github.com/Romainlg29/aeronautic/pull/108))
- `readFlightData` gives `airflow`: what the wind makes noise on, for `<EngineSoundAirflow>` of `@aeronautic/engine-sound`. It is a list of `AirflowPart`s, a type of `@aeronautic/core`, and `null` for a file captured before. ([#128](https://github.com/Romainlg29/aeronautic/pull/128))
- `<Contrails drag>` takes the drag that `flight-capture` worked out, from the new `capturedDrag(data)`, in place of `liftToDrag`: the trail is thicker in a turn and past the speed of sound, as the engines work harder. Left out, the drag is estimated as before. ([#107](https://github.com/Romainlg29/aeronautic/pull/107))
- The vapor can fly the lift that `flight-capture` worked out: `capturedLift(data)` reads it from a `.flight` file, and `<WingVaporCapture lift>`, the `lift` option or `setLift` take it. Left out, the lift is estimated as before. ([#106](https://github.com/Romainlg29/aeronautic/pull/106))
- The lift, the drag and the vapor are held to what wind tunnels measured. The leading-edge vortices suck as hard as on a real delta wing and burst where they do there, so their vapor is thicker. An aircraft deep in a stall lifts and drags like an F-16. `leadingEdgeSharpness` is 0.5 by default instead of 1, as thin wings keep half of their suction: a hard pull costs less speed. Set it to 1 to have the old drag. `leadingEdgeCoreRadius` is 0.2 by default instead of 0.02 and says how wide the vortex is, no longer how deep. Capture your aircraft again with `flight-capture`: one with a blunt tail had far too much drag past Mach 0.9, a fin had a third of its hold on the wind, and the stick lost its hold on the nose as soon as the wing stalled. The roll that a sideslip makes now levels off past 10°, as measured. ([#113](https://github.com/Romainlg29/aeronautic/pull/113))
- The vapor and the sea spray sit where the wing really carries its lift, the elevons' and the flaps' included: `flight-capture` now writes it to the `.flight` file, `capturedLift(data).spread` reads it, and `<WingVapor>` takes `pitch`, `roll` and `flaps`, from the flight if it has one. Older `.flight` files still fly the same, with the spread estimated as before: capture the model again to have it. ([#110](https://github.com/Romainlg29/aeronautic/pull/110))
- Stores weigh. Give a state in `states.json` a `massKilograms`, and what `carry` puts on the aircraft adds its weight where it hangs, moves the centre of mass and slows the roll. `read("mass")` includes it. The file also has what the wing's camber and twist lift with the nose level, and past Mach 1.2 an aircraft with a wide body lifts up to a tenth less, as measured. Past 15° of angle of attack a wide sideslip rolls the aircraft harder, as measured, and that needs no new file. For the rest, capture your aircraft again with `flight-capture`. Files made before still read, and their stores weigh nothing. A `CapturedAddition` that you write by hand now needs `massKilograms` and `massAtMeters`. ([#117](https://github.com/Romainlg29/aeronautic/pull/117))
- `@aeronautic/flight-model` no longer needs `@aeronautic/wing-vapor`: uninstall it if you draw no vapor. The code that measures a wing and works out its lift is in `@aeronautic/core` now, which exports `measureAirframe`, `liftCoefficient`, `trapezoidShape` and the rest. ([#121](https://github.com/Romainlg29/aeronautic/pull/121))

### Patch Changes

- `flight-capture` handles every layout of wings, tails and fins: ventral fins, three fins or more, winglets, T-tails, V-tails, biplanes, a canard with a tail, and a tail that overlaps the wing from above. Capture your aircraft again to have it. An aircraft with both a canard and a tailplane trails its vapor from the canard, whichever is longer. ([#114](https://github.com/Romainlg29/aeronautic/pull/114))
- A canard or a tail that overlaps the wing from above is told apart from it in the vapor's shape, and trails its own vapor. A biplane is two wings. It is the same for `captureAirframe` on a page and for `shape-capture`. `DepthView` has a `gap`: the open air between two things one over the other. `flight-capture` lifts each of them by itself faster than sound too. Capture an aircraft with such surfaces again to have it. ([#115](https://github.com/Romainlg29/aeronautic/pull/115))
- The radar cross-section and infrared signature readers are in the new
  `@aeronautic/signatures`, with the same names: import them from there instead of
  `@aeronautic/core`. Core's `@internal` `propellerLoads` and `rotorLoads` are
  gone into flight-model, their only user. The other packages now share with core
  what they each had a copy of. ([#122](https://github.com/Romainlg29/aeronautic/pull/122))

## 1.0.0-beta.3

### Minor Changes

- A captured aircraft now flies with its leading-edge flaps, with the drag measured from its own landing gear, and with what it carries: `carry({ "bay open": 1 })`, or `carried` on `<FlightModel>`, adds the drag of stores, pylons and open bays that `flight-capture --states` measured. `FlightData` has new fields: `leadingEdgeFlapRadians`, `gear` and `additions`. Files captured before still load and fly as they did. ([#94](https://github.com/Romainlg29/aeronautic/pull/94))
- Fly propeller aircraft and helicopters. `propellers` on `createAircraft` are blades turned by an engine's power, with a governor, their torque and their drag once the engine is dead. `createHelicopter` makes a helicopter from its rotors, its mass and its power: the throttle is its lever, the stick asks for angles and the pedals for a turn. It hovers, flies off, stands on its wheels and comes down without its engines. `writeBlades` writes what the blades do for `<Rotor>` and the engine sound. An aircraft with propellers is now placed at 60 m/s when no speed is given. ([#104](https://github.com/Romainlg29/aeronautic/pull/104))
- Turbulence now moves the aircraft, and burning fuel makes it lighter. `gustMetersPerSecond` on the flight model is the same dial as on `<CameraShake>`: the gusts are written to the flight as `gustUpMetersPerSecond` and `gustRightMetersPerSecond`, and a `<CameraShake>` on that flight shakes by them. With `fuelKilograms` in the aircraft's options the engines burn it off and stop when it is gone, and `read("fuel")` and `read("mass")` say what is left. ([#100](https://github.com/Romainlg29/aeronautic/pull/100))
- An aircraft can now stand, roll, brake, take off and land. Give it `wheels`, and give the model `groundY`, a height or a function of your terrain. `brake` is a new control, `place({ isOnGround: true })` stands it on its wheels, `groundFriction` wets the runway, and `writeWheel` tells a `<Tire>` of `@aeronautic/tires` when it touches and how hard. The wing lifts more and drags less near the ground. With the gear down the fly-by-wire asks for 2 g at most, and it no longer nods at landing speeds. ([#98](https://github.com/Romainlg29/aeronautic/pull/98))

## 1.0.0-beta.2

### Minor Changes

- `readFlightData` reads how an aircraft flies from the 39 kB file that the new `flight-capture` command works out of its model ahead of time. Give it to `buildAircraft` in place of a measured shape. `Aircraft` has a new field, `captured`, which is `null` for a measured one. ([#87](https://github.com/Romainlg29/aeronautic/pull/87))

## 1.0.0-beta.1

### Minor Changes

- Pause every effect in one place, or play them in slow motion: `<EffectClock timeScale={0} />` in React, `effectClock.timeScale` without it. ([#82](https://github.com/Romainlg29/aeronautic/pull/82))

## 1.0.0-beta.0

### Major Changes

- The first version: an aircraft flown by its own shape and its own engines. ([#47](https://github.com/Romainlg29/aeronautic/pull/47))
  Lift, drag and moments come from the wing, tail, fins and control surfaces
  measured off the 3D model, thrust from the exhaust `@aeronautic/afterburner`
  draws, on six axes from subsonic to supersonic, on the page or in a worker.
- It writes the shared flight of `@aeronautic/core`, which the other packages'
  effects and control surfaces follow.
- Ships an agent skill, `fly-an-aircraft`, for a coding agent to read. ([#50](https://github.com/Romainlg29/aeronautic/pull/50))
