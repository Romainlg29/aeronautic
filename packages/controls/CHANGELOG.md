# @aeronautic/controls

## 1.0.0-beta.1

### Minor Changes

- Pause every effect in one place, or play them in slow motion: `<EffectClock timeScale={0} />` in React, `effectClock.timeScale` without it. ([#82](https://github.com/Romainlg29/aeronautic/pull/82))

## 1.0.0-beta.0

### Major Changes

- **Breaking: every public name changed.** Names are camelCase and
  spell their unit (`altitudeM` is `altitudeMeters`), and there are no aliases
  for the old ones. Upgrade every `@aeronautic/*` package together. A script
  renames most of an app, and the
  [upgrade guide](https://romainlg29.github.io/aeronautic/docs/core/guides/upgrading/)
  has the rest. ([#50](https://github.com/Romainlg29/aeronautic/pull/50), [#52](https://github.com/Romainlg29/aeronautic/pull/52))
- **Breaking:** `<ControlSurfaces>` and the old `<Airframe>` are one,
  `<Airframe>`. It moves every part the model has, unless you put the parts
  inside it: `<Ailerons>` is `<AirframeAilerons>`, and `<AirframeDefaults>` is
  all of them. ([#52](https://github.com/Romainlg29/aeronautic/pull/52))
- **Breaking:** an engine's nozzle schedule is flat: `nozzle={{ idle }}` is
  `nozzleIdle`. ([#52](https://github.com/Romainlg29/aeronautic/pull/52))
- **Breaking:** `source` is `flight`, the shared flight. ([#52](https://github.com/Romainlg29/aeronautic/pull/52))
- Needs three 0.187; it was 0.186. ([#42](https://github.com/Romainlg29/aeronautic/pull/42))
- Works on React Three Fiber 10 beta as well as 9. The surfaces followed
  the flight a frame late on 10. ([#45](https://github.com/Romainlg29/aeronautic/pull/45))
- Ships an agent skill, `move-control-surfaces`, for a coding agent to read. ([#50](https://github.com/Romainlg29/aeronautic/pull/50))

## Earlier versions

See the [GitHub releases](https://github.com/Romainlg29/aeronautic/releases?q=controls-v&expanded=true).
