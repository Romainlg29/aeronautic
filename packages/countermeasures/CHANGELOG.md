# @aeronautic/countermeasures

## 1.0.0-beta.1

### Minor Changes

- Pause every effect in one place, or play them in slow motion: `<EffectClock timeScale={0} />` in React, `effectClock.timeScale` without it. ([#82](https://github.com/Romainlg29/aeronautic/pull/82))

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
  same names. `setSettings` replaces them all. `air`, `look` and
  `program` are gone. ([#52](https://github.com/Romainlg29/aeronautic/pull/52))
- **Breaking:** a dispenser is a child, `<CountermeasuresDispenser>`, in place
  of `<Dispenser>` and `airframe`. ([#52](https://github.com/Romainlg29/aeronautic/pull/52))
- **Breaking:** firing is an action, `ref.current.fire()` or
  `useCountermeasures((state) => state.fire)`, in place of the `fire`
  counter. ([#52](https://github.com/Romainlg29/aeronautic/pull/52))
- **Breaking:** `source` is `flight`, the shared flight. ([#52](https://github.com/Romainlg29/aeronautic/pull/52))
- **Breaking:** `G0` is `STANDARD_GRAVITY`, from `@aeronautic/core`. ([#50](https://github.com/Romainlg29/aeronautic/pull/50))
- Needs three 0.187; it was 0.186. ([#42](https://github.com/Romainlg29/aeronautic/pull/42))
- Works on React Three Fiber 10 beta as well as 9. ([#45](https://github.com/Romainlg29/aeronautic/pull/45))
- Ships an agent skill, `fire-flares-and-chaff`, for a coding agent to read. ([#50](https://github.com/Romainlg29/aeronautic/pull/50))

### Patch Changes

- Flares and chaff take about half the CPU time, and upload only what was
  laid. ([#46](https://github.com/Romainlg29/aeronautic/pull/46))

## Earlier versions

See the [GitHub releases](https://github.com/Romainlg29/aeronautic/releases?q=countermeasures-v&expanded=true).
