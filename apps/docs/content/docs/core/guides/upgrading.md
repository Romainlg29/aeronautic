---
title: Upgrading
description: "Every name is camelCase and spells its unit out: the script that moves an app, and what it can't."
---

Every package moved to one set of names at once: functions, variables and
fields are camelCase, and a number says its whole unit. `altitudeM` is
`altitudeMeters`, `moist_air` is `moistAir`. There are no aliases for the old
names, so upgrade every `@aeronautic/*` package together.

## Rename everything

A script does it, in place, on the folders you name. Commit first, so its
work is a diff you can read:

```sh
curl -O https://romainlg29.github.io/aeronautic/migrate/rename.mjs
curl -O https://romainlg29.github.io/aeronautic/migrate/names.json
node rename.mjs src
```

Then run your formatter and your typecheck. The [full list](../../reference/renamed/)
has each old name and its new one.

It also moves the `./tsl` entry points of `@aeronautic/afterburner` and
`@aeronautic/wing-vapor` to `./nodes`, and the presets, which have dashes
now: `"solid_booster"` is `"solid-booster"`.

## What took a new shape

A function with many numbers in a row takes them by name now. The components
kept their props. Only these need a hand:

| package           | before                                                                   | now                                                                                                                                     |
| ----------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| `afterburner`     | `anchor_adrift(ax, ay, az, x, y, z)`                                     | `anchorAdrift({ x, y, z }, x, y, z)`                                                                                                    |
| `afterburner`     | `plume_lod(length, distance, scale, fraction, detail, cheap)`            | `plumeLod(length, distance, scale, { minScreenFraction, detailDistanceMeters, cheapDistanceMeters })`                                   |
| `afterburner`     | `plume_span(origin, direction, radius, reach, far)`                      | `plumeSpan({ origin, direction }, radius, reach, far)`                                                                                  |
| `afterburner`     | `plume_field(frame, footprint, turbulent, context, options)`             | `plumeField(frame, { footprint, turbulent }, context, options)`                                                                         |
| `afterburner`     | `afterburner_pass(scene, camera, options)`                               | `createVolumePass(scene, camera, options)` from `@aeronautic/core`; `plumePass` is `volumePass`                                         |
| `wing-vapor`      | `vapor_state(airframe, flight, air, look, shape, history)`               | `vaporState({ airframe, flight, air, look, shape, history })`                                                                           |
| `wing-vapor`      | `vapor_field(field, shape, trails, point, effects)`                      | `vaporField({ field, shape, trails }, point, effects)`                                                                                  |
| `contrails`       | `wake(mass, load, span, density, airspeed, buoyancy, dissipation)`       | `wake({ massKilograms, loadFactor, spanMeters, airspeedMetersPerSecond }, { densityKilogramsPerCubicMeter, buoyancyRadiansPerSecond })` |
| `lights`          | `flash_at(pulse, period, time, "eye")`                                   | `flashSeen(pulse, period, time)`                                                                                                        |
| `lights`          | `flash_at(pulse, period, time, "camera", exposure)`                      | `flashFilmed(pulse, period, time, exposure)`                                                                                            |
| `lights`          | `navigation_intensity(side, azimuth, elevation, scale, spill)`           | `navigationIntensity(side, azimuth, elevation, { scale, spill })`                                                                       |
| `countermeasures` | `flare_light(flare, grain, perBand, target, speed, density, radiance)`   | `flareLight(flare, grain, { speedMetersPerSecond, densityKilogramsPerCubicMeter }, { luminousPerBand, target, radiance })`              |
| `countermeasures` | `dipole_tilt(chaff, fall, temperature, density, turbulence)`             | `dipoleTilt(chaff, fall, { temperatureKelvin, densityKilogramsPerCubicMeter, turbulenceSquareMetersPerCubicSecond })`                   |
| `countermeasures` | `G0` from `/physics`                                                     | `STANDARD_GRAVITY` from `@aeronautic/core`                                                                                              |
| `flight-model`    | `engine_thrust(engine, throttle, pressure, temperature, airspeed, mach)` | `engineThrust(engine, { throttle, pressurePascals, temperatureKelvin, airspeedMetersPerSecond, mach })`                                 |

## What is new

Some effects take their parts as children, where each is placed like any other
group: [`<TipVortices>` and the others](../../../wing-vapor/guides/the-day/#which-phenomena)
in `<WingVapor>`, [`<NavigationLight>`](../../../lights/guides/the-airframe/#as-children)
and its siblings in `<Lights>`,
[`<ContrailEngine>`](../../../contrails/guides/airframes/) in `<Contrails>` and
[`<Dispenser>`](../../../countermeasures/guides/programs/#where-they-leave-from) in
`<Countermeasures>`. The props that listed them still work.
