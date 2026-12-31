# @aeronautic/countermeasures

## 1.0.0-beta.3

### Patch Changes

- The radar cross-section and infrared signature readers are in the new
  `@aeronautic/signatures`, with the same names: import them from there instead of
  `@aeronautic/core`. Core's `@internal` `propellerLoads` and `rotorLoads` are
  gone into flight-model, their only user. The other packages now share with core
  what they each had a copy of. ([#122](https://github.com/Romainlg29/aeronautic/pull/122))

## 1.0.0-beta.2

### Minor Changes

- Flares, their smoke and chaff are carried by the wake of the aircraft that drops them. Give `<Countermeasures>` its `massKilograms` and `spanMeters`, which a captured shape has, and its `loadFactor` or a shared flight: a heavier aircraft or a harder pull throws them down faster. By default the wake is a 20 t fighter's, 14 m across, so chaff no longer hangs where it was let go. `massKilograms: 0` brings that back. ([980ee7e](https://github.com/Romainlg29/aeronautic/commit/980ee7e07c7b8f5cb91f2a7ca71dd8d9e2db392e))

  The wake's formulas, `wake`, `wakeDescent`, `linkTime` and `buoyancyFrequency`, are now in `@aeronautic/core`. `@aeronautic/contrails/physics` still exports them.
- Contrails, missiles' smoke, flares and the lights' glare are drawn for both eyes in a WebXR headset, hidden by what is in front of them. They read the frame's depth, which cannot be read there while it is drawn: the smoke showed through everything, or the frame went black. On a page nothing changes. ([#97](https://github.com/Romainlg29/aeronautic/pull/97))

  Flares' smoke is drawn in the same puffs as missiles' smoke, with its own shadow, in place of a flat ribbon. `quality` has `puffs`, the most along each flare's smoke: 384 at `high`.

  `countermeasures.flares` lists the flares in the air: each one's `position` in the world, its `velocity` and whether it is `lit`.
- A flare's flame is a white-hot head with a short, soft flame that flickers and fades into its smoke, in place of a flat strip some 40 m long. It gets shorter as the flare slows, and it catches and dies down with its glare instead of switching on and off. It looks right from every side, and to both eyes of a headset. ([#103](https://github.com/Romainlg29/aeronautic/pull/103))

  `flare.glowTimeSeconds` is 0.0175 by default, from 0.05: the flame is a quarter as long. `flare` has `riseSeconds` and `fadeSeconds`, and `flameStrength` is in `@aeronautic/countermeasures/physics`. Each of `countermeasures.flares` has its `ageSeconds` and its flame's `radiusMeters`.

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
