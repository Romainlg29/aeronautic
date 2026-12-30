---
title: Introduction
description: "What @aeronautic/engine-sound plays, what drives it, and what it needs."
---

`@aeronautic/engine-sound` makes an aircraft's engines heard, in
[React Three Fiber](https://r3f.docs.pmnd.rs) and three.js, with the browser's
Web Audio. There are no recordings: it loads no file, and every sound is worked
out from the engine.

- **The roar**: the jet mixing with the air, louder and deeper aft of the
  aircraft, with the level NASA's method gives for its speed, its heat and its
  size.
- **The crackle** of a fighter at full power: the shocks a loud jet's pressure
  steepens into.
- **The shocks' hiss**, when the jet leaves the nozzle off the air's pressure.
- **The fan**: the whine of its blades, their hiss, and the buzz-saw once their
  tips are supersonic, mostly ahead of the aircraft.
- **Propellers and rotors**: the beat of the blades, by their size, their speed and
  their thrust, and the rush of the air off them.
- **The wind on the airframe**: its wing, its flaps, its gear and its open bays,
  heard as an aircraft goes by with its engines at idle.
- **The way to the listener**: sound takes its time. It is heard from where the
  aircraft was when it left, its pitch up as it comes and down as it goes, its
  highs lost to the air. Ahead of a supersonic aircraft there is nothing.
- **The sonic boom**: the aircraft's shock wave as it goes by, as strong as its
  size, its weight and the distance make it.

## What drives it

The throttle, the airspeed and the altitude, from the flight or from props, and
each engine's nozzle, its exhaust and its fan. Where the aircraft and the camera
are is read from the scene, in metres.

- **`<EngineSound>`** has what the engines share: the volume, how loud full
  scale is, and the flight if no provider gives it.
- **`<EngineSoundNozzle>`** is one engine: where its nozzle is, which preset it
  starts from, and its throttle.
- **`<EngineSoundPropeller>`** and **`<EngineSoundRotor>`** are a propeller and a
  helicopter's rotor: where the hub is, the blades, and what they do.
- **`<EngineSoundAirflow>`** is the wind on the airframe: what it makes noise on,
  and how much of the gear, the flaps and the bays is out.
- **`<EngineSoundBoom>`** is the airframe's sonic boom: its length, its
  cross-section and its mass.

## Requirements

- React 19, React Three Fiber 9 (or 10), three 0.187.
- A click or a key press on the page: no browser plays sound before one.

It draws nothing, so any of three's renderers will do. Inside a
[`<FlightProvider>`](../../../core/guides/one-flight/) from `@aeronautic/core`,
it reads the shared flight, and inside an
[`<AirframeEngine>`](../../../controls/start/quick-start/) it sits on that
engine.

## What it leaves out

- The sound off the ground and off buildings.
- The engine that turns a propeller or a rotor: only the blades are heard.
- A cockpit or a cabin: inside one, turn `volume` down.

Next, [install it](../installation/).
