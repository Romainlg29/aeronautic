# @aeronautic/wing-vapor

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
- **Breaking:** the `./tsl` entry point is `./nodes`. ([#50](https://github.com/Romainlg29/aeronautic/pull/50))
- **Breaking:** settings are flat, each a prop of its own, and a class takes the
  same names. `setSettings` replaces them all. `airframe`, `air` and
  `look` are gone. ([#52](https://github.com/Romainlg29/aeronautic/pull/52))
- **Breaking:** the phenomena and the capture are children, `<WingVaporCone>`,
  `<WingVaporCapture>` and the others, in place of `effects` and `capture`. ([#52](https://github.com/Romainlg29/aeronautic/pull/52))
- **Breaking:** `source` is `flight`, the shared flight. ([#52](https://github.com/Romainlg29/aeronautic/pull/52))
- **Breaking:** the `WingVapor` class takes the shared flight's signs: a
  sideslip is positive with the air coming from the right, and a roll rate with
  the right wing going down. ([#52](https://github.com/Romainlg29/aeronautic/pull/52))
- Needs three 0.187; it was 0.186. ([#42](https://github.com/Romainlg29/aeronautic/pull/42))
- Inside core's `<Volumes>`, the vapor draws at half resolution, in less than
  half the GPU time. ([#48](https://github.com/Romainlg29/aeronautic/pull/48), [#49](https://github.com/Romainlg29/aeronautic/pull/49))
- Works on React Three Fiber 10 beta as well as 9. ([#45](https://github.com/Romainlg29/aeronautic/pull/45))
- Ships an agent skill, `add-wing-vapor`, for a coding agent to read. ([#50](https://github.com/Romainlg29/aeronautic/pull/50))

### Patch Changes

- Each ray marches only through the parts it crosses, with one shadow lookup a
  sample instead of three, so the vapor is cheaper at full resolution too. Its
  grain and shading differ slightly. ([#46](https://github.com/Romainlg29/aeronautic/pull/46), [#48](https://github.com/Romainlg29/aeronautic/pull/48))

## Earlier versions

See the [GitHub releases](https://github.com/Romainlg29/aeronautic/releases?q=wing-vapor-v&expanded=true).
