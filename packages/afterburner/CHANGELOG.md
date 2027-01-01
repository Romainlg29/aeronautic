# @aeronautic/afterburner

## 1.0.0-beta.2

### Minor Changes

- A lit burner lights the scene: the tail, the ground and the sea, in the colour and at the strength of its own gas, and calm water mirrors it as a streak. Engines side by side share one of three's lights. It is on from the `medium` quality up; `quality={{ lights: 0 }}` turns it off. `plumeGlow`, in `/physics`, gives an engine's light without drawing it. ([#111](https://github.com/Romainlg29/aeronautic/pull/111))

### Patch Changes

- The radar cross-section and infrared signature readers are in the new
  `@aeronautic/signatures`, with the same names: import them from there instead of
  `@aeronautic/core`. Core's `@internal` `propellerLoads` and `rotorLoads` are
  gone into flight-model, their only user. The other packages now share with core
  what they each had a copy of. ([#122](https://github.com/Romainlg29/aeronautic/pull/122))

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
- **Breaking:** the `./tsl` entry point is `./nodes`, and presets have dashes:
  `"solid_booster"` is `"solid-booster"`. ([#50](https://github.com/Romainlg29/aeronautic/pull/50))
- **Breaking:** settings are flat, each a prop of its own, and a class takes the
  same names. `setSettings` replaces them all. `params` and `profile` are gone. ([#52](https://github.com/Romainlg29/aeronautic/pull/52))
- **Breaking:** `source` is `flight`, the shared flight. ([#52](https://github.com/Romainlg29/aeronautic/pull/52))
- **Breaking:** `afterburner_pass` is `createVolumePass`, from
  `@aeronautic/core`. ([#50](https://github.com/Romainlg29/aeronautic/pull/50))
- Inside core's `<Volumes>`, the plumes draw at half resolution. ([#49](https://github.com/Romainlg29/aeronautic/pull/49))
- Works on React Three Fiber 10 beta as well as 9. ([#45](https://github.com/Romainlg29/aeronautic/pull/45))
- Ships an agent skill, `add-engine-plumes`, for a coding agent to read. ([#50](https://github.com/Romainlg29/aeronautic/pull/50))

### Patch Changes

- A plume at a steady throttle costs less CPU time: its reach is kept until it
  changes. ([#46](https://github.com/Romainlg29/aeronautic/pull/46))

## Earlier versions

See the [GitHub releases](https://github.com/Romainlg29/aeronautic/releases?q=afterburner-v&expanded=true).
