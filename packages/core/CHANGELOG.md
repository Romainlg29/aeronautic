# @aeronautic/core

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
