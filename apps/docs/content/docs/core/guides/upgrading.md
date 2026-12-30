---
title: Upgrading
description: "One look for every package: what moved, the script that renames most of it, and what it can't."
---

Every package has the same look in 1.0, which is in beta: install each with
`@beta`, as in `pnpm add @aeronautic/core@beta`. Upgrade every `@aeronautic/*`
package together: there are no aliases for the old names.

- **Names are camelCase and spell their unit.** `altitudeM` is
  `altitudeMeters`, `moist_air` is `moistAir`.
- **Settings are flat.** Each is a prop of its own, and a class takes the same
  ones: no `air={{ … }}`, `look={{ … }}` or `params={{ … }}` round them.
- **What an effect is made of are its children**, each named after it: an
  engine, a light, a dispenser, a control surface.
- **Every component has a hook**, `useContrails()` for `<Contrails>`, which gives
  its class or one of its actions to whatever is inside it.
- **`flight` is the shared `Flight`**, in every package. It was `source`.

## Rename what has a new name

A script does it, in place, on the folders you name. Commit first, so its
work is a diff you can read:

```sh
curl -O https://romainlg29.github.io/aeronautic/migrate/rename.mjs
curl -O https://romainlg29.github.io/aeronautic/migrate/names.json
node rename.mjs src
```

It renames the components as well where a file imports them from us:
`<ControlSurfaces>` is `<Airframe>`, `<Ailerons>` is `<AirframeAilerons>`. Then
run your formatter and your typecheck. The [full list](../../reference/renamed/)
has each old name and its new one.

It also moves the `./tsl` entry points of `@aeronautic/afterburner` and
`@aeronautic/wing-vapor` to `./nodes`, and the presets, which have dashes
now: `"solid_booster"` is `"solid-booster"`.

## Flatten the settings

The script leaves these to you, and the typecheck finds each one. Take the
braces off:

```tsx
// Before
<Contrails
  airframe={{ massKilograms: 20_000, spanMeters: 14, engines: [[0, 0, 7]] }}
  air={{ altitudeMeters: 11_000, relativeHumidity: 0.66 }}
  look={{ exposure: 0.8 }}
/>

// Now
<Contrails
  massKilograms={20_000}
  spanMeters={14}
  altitudeMeters={11_000}
  relativeHumidity={0.66}
  exposure={0.8}
>
  <ContrailEngine position={[0, 0, 7]} />
</Contrails>
```

| component            | gone                                                                | now                                                                                                |
| -------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `<Afterburner>`      | `params`                                                            | a prop each                                                                                        |
| `<AfterburnerBatch>` | `profile`                                                           | a prop each                                                                                        |
| `<Contrails>`        | `airframe`, `flight={{}}`, `air`, `look`                            | a prop each; `engines` are `<ContrailEngine>`s                                                     |
| `<WingVapor>`        | `airframe`, `flight={{}}`, `air`, `look`                            | a prop each                                                                                        |
| `<WingVapor>`        | `effects`                                                           | the phenomena as children, `<WingVaporCone>` and the others                                        |
| `<WingVapor>`        | `capture`, `captureFilter`, `measured`, `onCaptured`                | `<WingVaporCapture filter onCapture measured>` inside it                                           |
| `<Lights>`           | `air`, `look`                                                       | a prop each                                                                                        |
| `<Lights>`           | `airframe`, `navigation`, `anticollision`, `switches`, `illuminate` | `<NavigationLight>`, `<AntiCollisionLight>`, `<LandingLight>`, with `on` and `illuminates` on each |
| `<Countermeasures>`  | `flight={{}}`, `air`, `look`, `program`                             | a prop each                                                                                        |
| `<Countermeasures>`  | `airframe`, `<Dispenser>`                                           | `<CountermeasuresDispenser>`                                                                       |
| `<Countermeasures>`  | the `fire` counter                                                  | `ref.current.fire()`, or `useCountermeasures((state) => state.fire)`                               |
| `<FlightModel>`      | `air={{ wind }}`                                                    | `windMetersPerSecond`, `temperatureOffsetKelvin`, `seaLevelY`                                      |

Left without children, an effect has its defaults: a fighter's lights, its two
engines, its dispensers. The first child you give replaces them all. To add one
to them, put the defaults back beside it: `<LightsDefaults />`,
`<CountermeasuresDefaults />`.

## The classes

A class takes the same flat settings, and one method changes them.
`setSettings` **replaces** them all, so one left out goes back to its default.
Spread the last ones to change one:

```ts
// Before
vapor.updateLook({ exposure: 0.8 });
nozzle.updateParams({ exitMach: 1.6 });

// Now
vapor.setSettings({ ...vapor.settings, exposure: 0.8 });
nozzle.setSettings({ ...nozzle.settings, exitMach: 1.6 });
```

It stands for every `updateAir`, `setLook`, `updateParams`, `setProfile`, `setHaze`
and their like. For what changes every frame, write a [`Flight`](../writing-it/)
and give it to the class.

## The flight

| before                                               | now                                                    |
| ---------------------------------------------------- | ------------------------------------------------------ |
| `source={flight}`, `source={null}`                   | `flight={flight}`, `flight={null}`                     |
| `useFlightStore()`                                   | `useFlight()`, which throws outside a provider         |
| `useFlight(select, { hz: 10 })`                      | `useFlight(select, { maximumHertz: 10 })`              |
| `<FlightProvider initial>`                           | `<FlightProvider initialValues>`                       |
| `<FlightProvider wind>`, `flight.track(…, { wind })` | `windMetersPerSecond`                                  |
| `<Volumes outputNode backdropNode>`                  | `initialOutputNode`, `initialBackdropNode`             |
| `<FlightModel initial stepHertz worker>`             | `initialPlacement`, `initialStepHertz`, `createWorker` |

A prop whose name starts with `initial` is read once. In development, changing
it says so in the console.

A sideslip is positive with the air coming from the right, and a roll rate with
the right wing going down, in every package.

## The controls

`<ControlSurfaces>` and the old `<Airframe>` are one: `<Airframe object animations>`
moves every part the model has, unless you put the parts inside it. An engine's
nozzle schedule is flat: `nozzle={{ idle }}` is `nozzleIdle`.

```tsx
// Before
<ControlSurfaces object={gltf.scene} exhaust={<Afterburner />} />

// Now
<Airframe object={gltf.scene}>
  <AirframeDefaults>
    <Afterburner />
  </AirframeDefaults>
</Airframe>
```

## The functions that took a new shape

A function with many numbers in a row takes them by name now:

| package           | before                                                                   | now                                                                                                                                     |
| ----------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| `afterburner`     | `anchor_adrift(ax, ay, az, x, y, z)`                                     | `anchorAdrift({ x, y, z }, x, y, z)`                                                                                                    |
| `afterburner`     | `plume_lod(length, distance, scale, fraction, detail, cheap)`            | `plumeLod(length, distance, scale, { minScreenFraction, detailDistanceMeters, cheapDistanceMeters })`                                   |
| `afterburner`     | `plume_span(origin, direction, radius, reach, far)`                      | `plumeSpan({ origin, direction }, radius, reach, far)`                                                                                  |
| `afterburner`     | `plume_field(frame, footprint, turbulent, context, options)`             | `plumeField(frame, { footprint, turbulent }, context, options)`                                                                         |
| `afterburner`     | `afterburner_pass(scene, camera, options)`                               | `createVolumePass(scene, camera, options)` from `@aeronautic/core`; `plumePass` is `volumePass`                                         |
| `wing-vapor`      | `vapor_state(airframe, flight, air, look, shape, history)`               | `vaporState({ airframe, flight, air, look, shape, history })`                                                                           |
| `wing-vapor`      | `vapor_field(field, shape, trails, point, effects)`                      | `vaporField({ field, shape, trails }, point, effects)`                                                                                  |
| `wing-vapor`      | `measure_airframe`, and the wing's shape and lift from `/physics`        | `measureAirframe`, `liftCoefficient`, `trapezoidShape` and the rest from `@aeronautic/core`                                             |
| `core`            | the radar and infrared readers, such as `readRadarCrossSection`          | the same names from `@aeronautic/signatures`                                                                                            |
| `contrails`       | `wake(mass, load, span, density, airspeed, buoyancy, dissipation)`       | `wake({ massKilograms, loadFactor, spanMeters, airspeedMetersPerSecond }, { densityKilogramsPerCubicMeter, buoyancyRadiansPerSecond })` |
| `lights`          | `flash_at(pulse, period, time, "eye")`                                   | `flashSeen(pulse, period, time)`                                                                                                        |
| `lights`          | `flash_at(pulse, period, time, "camera", exposure)`                      | `flashFilmed(pulse, period, time, exposure)`                                                                                            |
| `lights`          | `navigation_intensity(side, azimuth, elevation, scale, spill)`           | `navigationIntensity(side, azimuth, elevation, { scale, spill })`                                                                       |
| `countermeasures` | `flare_light(flare, grain, perBand, target, speed, density, radiance)`   | `flareLight(flare, grain, { speedMetersPerSecond, densityKilogramsPerCubicMeter }, { luminousPerBand, target, radiance })`              |
| `countermeasures` | `dipole_tilt(chaff, fall, temperature, density, turbulence)`             | `dipoleTilt(chaff, fall, { temperatureKelvin, densityKilogramsPerCubicMeter, turbulenceSquareMetersPerCubicSecond })`                   |
| `countermeasures` | `G0` from `/physics`                                                     | `STANDARD_GRAVITY` from `@aeronautic/core`                                                                                              |
| `flight-model`    | `engine_thrust(engine, throttle, pressure, temperature, airspeed, mach)` | `engineThrust(engine, { throttle, pressurePascals, temperatureKelvin, airspeedMetersPerSecond, mach })`                                 |
