# @aeronautic/flight-model

[![npm](https://img.shields.io/npm/v/@aeronautic/flight-model/beta)](https://www.npmjs.com/package/@aeronautic/flight-model)
[![CI](https://github.com/Romainlg29/aeronautic/actions/workflows/ci.yml/badge.svg)](https://github.com/Romainlg29/aeronautic/actions/workflows/ci.yml)
[![MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

A **flight model** for three.js and
[React Three Fiber](https://r3f.docs.pmnd.rs): an aircraft flown by its own
shape and its own engines.

- **Lift, drag and moments** from the wing, tail, fins and control surfaces
  measured off the 3D model.
- **Thrust** from the exhaust `@aeronautic/afterburner` draws, mixture
  included, with altitude, speed and ram.
- **Propellers** and **helicopters**: the pull, the lift and the torque of
  their blades, a governor, hovering and autorotation.
- **Thrust vectoring** that turns the aircraft, most of all when it is slow.
- **Subsonic, transonic and supersonic**, on six axes, fly-by-wire or direct.
- **On the page or in a worker**, one aircraft or a hundred.

It draws nothing. It writes the shared flight from `@aeronautic/core`, which the
other packages' effects and control surfaces follow.

**[Docs](https://romainlg29.github.io/aeronautic/docs/flight-model/start/introduction/)** ·
**[Fly the docs' fighter](https://romainlg29.github.io/aeronautic/docs/flight-model/examples/fly-the-fighter/)**

## Install

```bash
pnpm add @aeronautic/flight-model@beta @aeronautic/wing-vapor@beta @aeronautic/core@beta three@~0.187
```

## Quick start

```tsx
import { resolveAfterburnerParams } from "@aeronautic/afterburner";
import { createAircraft } from "@aeronautic/flight-model";
import { FlightModel } from "@aeronautic/flight-model/react";

const engine = resolveAfterburnerParams({ nozzleRadiusMeters: 0.4 });

const aircraft = createAircraft(scene, {
  massKilograms: 12_000,
  engines: [{ settings: engine, at: nodes.Exhaust }],
});

<FlightModel
  aircraft={aircraft}
  initialPlacement={{ position: [0, 2000, 0], airspeedMetersPerSecond: 200 }}
  input={() => pilot.current}
>
  <primitive object={scene} />
</FlightModel>;
```

The model must be in metres, with its origin at its centre of mass, or
`centreOfMass` given.

The `flight-capture` command in the repository does the measuring
[ahead of time](https://romainlg29.github.io/aeronautic/docs/flight-model/guides/captured-aircraft/)
instead, into a 64 kB file for `readFlightData` and `buildAircraft`. The file also has the
gear's drag, and the drag and weight of stores and open bays for `carry`.

With `wheels` on the aircraft and `groundY` on the model, it also
[takes off and lands](https://romainlg29.github.io/aeronautic/docs/flight-model/examples/take-off-and-land/).
With a `collision` captured from its model, it also
[lands on its belly and strikes its tail](https://romainlg29.github.io/aeronautic/docs/flight-model/guides/on-the-ground/).

`propellers` in place of `engines` fly a
[propeller aircraft](https://romainlg29.github.io/aeronautic/docs/flight-model/examples/fly-a-propeller-aircraft/),
and `createHelicopter` makes a
[helicopter](https://romainlg29.github.io/aeronautic/docs/flight-model/examples/fly-a-helicopter/).

## How far to trust it

It is textbook aerodynamics, not CFD: a believable aircraft for a game or a
simulator, not one to certify. Lift is good to ten or twenty per cent, and drag
is a first estimate. The docs say
[what it leaves out](https://romainlg29.github.io/aeronautic/docs/flight-model/how-it-works/what-it-leaves-out/).

## Agent skills

The package ships `fly-an-aircraft`, `take-off-and-land`, `add-turbulence-and-fuel` and `fly-propellers-and-helicopters`
for coding agents, in `skills/`.
`npx @tanstack/intent@latest install` wires them in.

## License

[MIT](LICENSE) © Romain Le Gall
