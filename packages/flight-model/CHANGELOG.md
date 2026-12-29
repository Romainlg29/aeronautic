# @aeronautic/flight-model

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
