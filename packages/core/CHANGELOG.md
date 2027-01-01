# @aeronautic/core

## 1.0.0-beta.4

### Major Changes

- The radar cross-section and infrared signature readers are in the new
  `@aeronautic/signatures`, with the same names: import them from there instead of
  `@aeronautic/core`. Core's `@internal` `propellerLoads` and `rotorLoads` are
  gone into flight-model, their only user. The other packages now share with core
  what they each had a copy of. ([#122](https://github.com/Romainlg29/aeronautic/pull/122))

### Minor Changes

- `readFlightData` gives `airflow`: what the wind makes noise on, for `<EngineSoundAirflow>` of `@aeronautic/engine-sound`. It is a list of `AirflowPart`s, a type of `@aeronautic/core`, and `null` for a file captured before. ([#128](https://github.com/Romainlg29/aeronautic/pull/128))
- `<CameraShake lift massKilograms>` shakes the camera by the lift that `flight-capture` worked out, from `capturedLift` in `@aeronautic/flight-model`: gusts grow with the wing's real slope at that speed and angle. Left out, it shakes as before. The `LiftTable` type is core's now, and wing-vapor still exports it. ([#107](https://github.com/Romainlg29/aeronautic/pull/107))
- A canard or a tail that overlaps the wing from above is told apart from it in the vapor's shape, and trails its own vapor. A biplane is two wings. It is the same for `captureAirframe` on a page and for `shape-capture`. `DepthView` has a `gap`: the open air between two things one over the other. `flight-capture` lifts each of them by itself faster than sound too. Capture an aircraft with such surfaces again to have it. ([#115](https://github.com/Romainlg29/aeronautic/pull/115))
- `@aeronautic/flight-model` no longer needs `@aeronautic/wing-vapor`: uninstall it if you draw no vapor. The code that measures a wing and works out its lift is in `@aeronautic/core` now, which exports `measureAirframe`, `liftCoefficient`, `trapezoidShape` and the rest. ([#121](https://github.com/Romainlg29/aeronautic/pull/121))

### Patch Changes

- Share how a captured table is read between two of its values, for `@aeronautic/flight-model` and `@aeronautic/wing-vapor`. ([#110](https://github.com/Romainlg29/aeronautic/pull/110))

## 1.0.0-beta.3

### Minor Changes

- Flares, their smoke and chaff are carried by the wake of the aircraft that drops them. Give `<Countermeasures>` its `massKilograms` and `spanMeters`, which a captured shape has, and its `loadFactor` or a shared flight: a heavier aircraft or a harder pull throws them down faster. By default the wake is a 20 t fighter's, 14 m across, so chaff no longer hangs where it was let go. `massKilograms: 0` brings that back. ([980ee7e](https://github.com/Romainlg29/aeronautic/commit/980ee7e07c7b8f5cb91f2a7ca71dd8d9e2db392e))

  The wake's formulas, `wake`, `wakeDescent`, `linkTime` and `buoyancyFrequency`, are now in `@aeronautic/core`. `@aeronautic/contrails/physics` still exports them.
- Turbulence now moves the aircraft, and burning fuel makes it lighter. `gustMetersPerSecond` on the flight model is the same dial as on `<CameraShake>`: the gusts are written to the flight as `gustUpMetersPerSecond` and `gustRightMetersPerSecond`, and a `<CameraShake>` on that flight shakes by them. With `fuelKilograms` in the aircraft's options the engines burn it off and stop when it is gone, and `read("fuel")` and `read("mass")` say what is left. ([#100](https://github.com/Romainlg29/aeronautic/pull/100))
- Contrails, missiles' smoke, flares and the lights' glare are drawn for both eyes in a WebXR headset, hidden by what is in front of them. They read the frame's depth, which cannot be read there while it is drawn: the smoke showed through everything, or the frame went black. On a page nothing changes. ([#97](https://github.com/Romainlg29/aeronautic/pull/97))

  Flares' smoke is drawn in the same puffs as missiles' smoke, with its own shadow, in place of a flat ribbon. `quality` has `puffs`, the most along each flare's smoke: 384 at `high`.

  `countermeasures.flares` lists the flares in the air: each one's `position` in the world, its `velocity` and whether it is `lit`.

### Patch Changes

- Fly propeller aircraft and helicopters. `propellers` on `createAircraft` are blades turned by an engine's power, with a governor, their torque and their drag once the engine is dead. `createHelicopter` makes a helicopter from its rotors, its mass and its power: the throttle is its lever, the stick asks for angles and the pedals for a turn. It hovers, flies off, stands on its wheels and comes down without its engines. `writeBlades` writes what the blades do for `<Rotor>` and the engine sound. An aircraft with propellers is now placed at 60 m/s when no speed is given. ([#104](https://github.com/Romainlg29/aeronautic/pull/104))
- Draw a propeller: `bladePitchRadians` turns a rotor's blades to its disc, so from a side the coming ones look wide and the
  going ones thin. `seenChord` in `@aeronautic/rotor/physics` is the same formula on the CPU. ([#93](https://github.com/Romainlg29/aeronautic/pull/93))
- React Three Fiber 10 no longer logs its notice about `state.gl` when an effect or `<Volumes>` mounts. ([#83](https://github.com/Romainlg29/aeronautic/pull/83))
- A flare's flame is a white-hot head with a short, soft flame that flickers and fades into its smoke, in place of a flat strip some 40 m long. It gets shorter as the flare slows, and it catches and dies down with its glare instead of switching on and off. It looks right from every side, and to both eyes of a headset. ([#103](https://github.com/Romainlg29/aeronautic/pull/103))

  `flare.glowTimeSeconds` is 0.0175 by default, from 0.05: the flame is a quarter as long. `flare` has `riseSeconds` and `fadeSeconds`, and `flameStrength` is in `@aeronautic/countermeasures/physics`. Each of `countermeasures.flares` has its `ageSeconds` and its flame's `radiusMeters`.

## 1.0.0-beta.2

### Minor Changes

- `readRadarCrossSection` reads a `.rcs` file of the `radar-capture` command on the page, with no WebAssembly: how large an aircraft looks to a radar, from any side. `radarDetectionRangeMeters` says how far away a radar finds it, and `radarFlickerSquareMeters` draws one scan of a flickering echo. All give the same bits as the Rust reader. ([#88](https://github.com/Romainlg29/aeronautic/pull/88))
- `readCapture` reads an aircraft's shape that the new `shape-capture` command measured ahead of time on a GPU: its wing, its body and its engines, in a file of 2.5 kB. Give it to `<WingVaporCapture measured={…}>` or `new WingVapor({ capture })` in place of measuring the model on the page. ([#85](https://github.com/Romainlg29/aeronautic/pull/85))

## 1.0.0-beta.1

### Minor Changes

- Pause every effect in one place, or play them in slow motion: `<EffectClock timeScale={0} />` in React, `effectClock.timeScale` without it. ([#82](https://github.com/Romainlg29/aeronautic/pull/82))
- Add `<CameraShake>` and the `CameraShake` class: the camera shaken by the air's gusts, by the wing's buffet in a hard pull, and by the jolts `useCameraShake` gives it, a touchdown or a blast. ([#75](https://github.com/Romainlg29/aeronautic/pull/75))

### Patch Changes

- `Flight.track` reads a steady airspeed when physics steps slower or faster than the screen draws. It swung by 15 % at 144 Hz over 60 Hz physics. ([#82](https://github.com/Romainlg29/aeronautic/pull/82))

## 1.0.0-beta.0

### Major Changes

- **Breaking: every public name changed.** Names are camelCase and
  spell their unit (`altitudeM` is `altitudeMeters`), and there are no aliases
  for the old ones. Upgrade every `@aeronautic/*` package together. A script
  renames most of an app, and the
  [upgrade guide](https://romainlg29.github.io/aeronautic/docs/core/guides/upgrading/)
  has the rest. ([#50](https://github.com/Romainlg29/aeronautic/pull/50), [#52](https://github.com/Romainlg29/aeronautic/pull/52))
- **Breaking:** `useFlight()` is the flight and throws outside a
  `<FlightProvider>`; it replaces `useFlightStore()`. `initial` is
  `initialValues`, `wind` is `windMetersPerSecond` and `hz` is
  `maximumHertz`. ([#52](https://github.com/Romainlg29/aeronautic/pull/52))
- `<Volumes>` draws the plumes and the vapor inside it at half resolution, with
  no render pipeline to write. ([#49](https://github.com/Romainlg29/aeronautic/pull/49))
- `createVolumeLayer` draws only the volumes, to composite in a render pipeline
  of your own. ([#57](https://github.com/Romainlg29/aeronautic/pull/57))
- `useFrameOrder()` keeps one frame order on React Three Fiber 9 and 10, which
  read a priority the opposite way. On 10, everything that read the flight was a
  frame late. ([#45](https://github.com/Romainlg29/aeronautic/pull/45))
- Ships three agent skills, `share-one-flight`, `draw-volumes` and
  `upgrade-names`, for a coding agent to read. ([#50](https://github.com/Romainlg29/aeronautic/pull/50))

### Patch Changes

- The half-resolution pass evens its dither out, so it shows no dots, and skips
  the pixels with no volume near them. ([#48](https://github.com/Romainlg29/aeronautic/pull/48))
- A volume drawn at half resolution shows over a canvas with no background; it
  disappeared. ([#51](https://github.com/Romainlg29/aeronautic/pull/51))
- Trails upload only the vertices laid since the last frame, not the whole
  buffer. ([#46](https://github.com/Romainlg29/aeronautic/pull/46))

## Earlier versions

See the [GitHub releases](https://github.com/Romainlg29/aeronautic/releases?q=core-v&expanded=true).
