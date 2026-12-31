# @aeronautic/contrails

## 1.0.0-beta.3

### Minor Changes

- `<Contrails drag>` takes the drag that `flight-capture` worked out, from the new `capturedDrag(data)`, in place of `liftToDrag`: the trail is thicker in a turn and past the speed of sound, as the engines work harder. Left out, the drag is estimated as before. ([#107](https://github.com/Romainlg29/aeronautic/pull/107))
- Missiles' smoke costs less to draw as it ages: smoke older than 6 s is drawn with fewer, bigger puffs, down to a quarter as many, so trails cover the screen over themselves less. `quality={{ thinningAfterSeconds }}` sets when, and `Infinity`, as `ultra` has, keeps every puff. ([#130](https://github.com/Romainlg29/aeronautic/pull/130))

### Patch Changes

- The radar cross-section and infrared signature readers are in the new
  `@aeronautic/signatures`, with the same names: import them from there instead of
  `@aeronautic/core`. Core's `@internal` `propellerLoads` and `rotorLoads` are
  gone into flight-model, their only user. The other packages now share with core
  what they each had a copy of. ([#122](https://github.com/Romainlg29/aeronautic/pull/122))

## 1.0.0-beta.2

### Minor Changes

- Contrails, missiles' smoke, flares and the lights' glare are drawn for both eyes in a WebXR headset, hidden by what is in front of them. They read the frame's depth, which cannot be read there while it is drawn: the smoke showed through everything, or the frame went black. On a page nothing changes. ([#97](https://github.com/Romainlg29/aeronautic/pull/97))

  Flares' smoke is drawn in the same puffs as missiles' smoke, with its own shadow, in place of a flat ribbon. `quality` has `puffs`, the most along each flare's smoke: 384 at `high`.

  `countermeasures.flares` lists the flares in the air: each one's `position` in the world, its `velocity` and whether it is `lit`.

### Patch Changes

- Flares, their smoke and chaff are carried by the wake of the aircraft that drops them. Give `<Countermeasures>` its `massKilograms` and `spanMeters`, which a captured shape has, and its `loadFactor` or a shared flight: a heavier aircraft or a harder pull throws them down faster. By default the wake is a 20 t fighter's, 14 m across, so chaff no longer hangs where it was let go. `massKilograms: 0` brings that back. ([980ee7e](https://github.com/Romainlg29/aeronautic/commit/980ee7e07c7b8f5cb91f2a7ca71dd8d9e2db392e))

  The wake's formulas, `wake`, `wakeDescent`, `linkTime` and `buoyancyFrequency`, are now in `@aeronautic/core`. `@aeronautic/contrails/physics` still exports them.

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
