# @aeronautic/contrails

## 1.0.0-beta.1

### Minor Changes

- Pause every effect in one place, or play them in slow motion: `<EffectClock timeScale={0} />` in React, `effectClock.timeScale` without it. ([#82](https://github.com/Romainlg29/aeronautic/pull/82))
- Missile smoke: `<MissileSmoke>` and `<MissileMotor>`, and the `MissileSmoke` class. A trail is laid along each missile's path while its motor burns, dense or faint by its propellant, and stays in the air once the missile is gone. ([#74](https://github.com/Romainlg29/aeronautic/pull/74))

### Patch Changes

- Trails, flares' smoke and chaff are sorted among the other effects by how far they are, so what is nearer is drawn in front. ([#82](https://github.com/Romainlg29/aeronautic/pull/82))

## 1.0.0-beta.0

### Major Changes

- **Breaking: every public name changed.** Names are camelCase and
  spell their unit (`altitudeM` is `altitudeMeters`), and there are no aliases
  for the old ones. Upgrade every `@aeronautic/*` package together. A script
  renames most of an app, and the
  [upgrade guide](https://romainlg29.github.io/aeronautic/docs/core/guides/upgrading/)
  has the rest. ([#50](https://github.com/Romainlg29/aeronautic/pull/50), [#52](https://github.com/Romainlg29/aeronautic/pull/52))
- **Breaking:** settings are flat, each a prop of its own, and a class takes the
  same names. `setSettings` replaces them all. `airframe`, `air` and
  `look` are gone. ([#52](https://github.com/Romainlg29/aeronautic/pull/52))
- **Breaking:** the engines are children, `<ContrailEngine>`, in place of
  `engines`. ([#52](https://github.com/Romainlg29/aeronautic/pull/52))
- **Breaking:** `source` is `flight`, the shared flight. ([#52](https://github.com/Romainlg29/aeronautic/pull/52))
- Needs three 0.187; it was 0.186. ([#42](https://github.com/Romainlg29/aeronautic/pull/42))
- `TrailHistory.layAll` and `createLaidTrails` lay every engine's trail in one
  walk of the path. ([#46](https://github.com/Romainlg29/aeronautic/pull/46))
- Works on React Three Fiber 10 beta as well as 9. ([#45](https://github.com/Romainlg29/aeronautic/pull/45))
- Ships an agent skill, `add-contrails`, for a coding agent to read. ([#50](https://github.com/Romainlg29/aeronautic/pull/50))

### Patch Changes

- The trails take less than half the CPU time, and upload only the layers that
  hold puffs. ([#46](https://github.com/Romainlg29/aeronautic/pull/46))

## Earlier versions

See the [GitHub releases](https://github.com/Romainlg29/aeronautic/releases?q=contrails-v&expanded=true).
