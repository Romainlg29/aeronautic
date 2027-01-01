# @aeronautic/lights

## 1.0.0-beta.3

### Patch Changes

- The radar cross-section and infrared signature readers are in the new
  `@aeronautic/signatures`, with the same names: import them from there instead of
  `@aeronautic/core`. Core's `@internal` `propellerLoads` and `rotorLoads` are
  gone into flight-model, their only user. The other packages now share with core
  what they each had a copy of. ([#122](https://github.com/Romainlg29/aeronautic/pull/122))

## 1.0.0-beta.2

### Patch Changes

- Contrails, missiles' smoke, flares and the lights' glare are drawn for both eyes in a WebXR headset, hidden by what is in front of them. They read the frame's depth, which cannot be read there while it is drawn: the smoke showed through everything, or the frame went black. On a page nothing changes. ([#97](https://github.com/Romainlg29/aeronautic/pull/97))

  Flares' smoke is drawn in the same puffs as missiles' smoke, with its own shadow, in place of a flat ribbon. `quality` has `puffs`, the most along each flare's smoke: 384 at `high`.

  `countermeasures.flares` lists the flares in the air: each one's `position` in the world, its `velocity` and whether it is `lit`.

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
- **Breaking:** settings are flat, each a prop of its own, and a class takes the
  same names. `setSettings` replaces them all. `air` and `look` are gone. ([#52](https://github.com/Romainlg29/aeronautic/pull/52))
- **Breaking:** the lights are children, `<NavigationLight>`,
  `<AntiCollisionLight>` and `<LandingLight>`, with `on` and `illuminates` on
  each, in place of `navigation`, `anticollision`, `switches` and
  `illuminate`. ([#50](https://github.com/Romainlg29/aeronautic/pull/50), [#52](https://github.com/Romainlg29/aeronautic/pull/52))
- **Breaking:** `source` is `flight`, the shared flight. ([#52](https://github.com/Romainlg29/aeronautic/pull/52))
- Needs three 0.187; it was 0.186. ([#42](https://github.com/Romainlg29/aeronautic/pull/42))
- Works on React Three Fiber 10 beta as well as 9. ([#45](https://github.com/Romainlg29/aeronautic/pull/45))
- Ships an agent skill, `light-an-aircraft`, for a coding agent to read. ([#50](https://github.com/Romainlg29/aeronautic/pull/50))

### Patch Changes

- The glare takes a little less CPU time a frame. ([#46](https://github.com/Romainlg29/aeronautic/pull/46))

## Earlier versions

See the [GitHub releases](https://github.com/Romainlg29/aeronautic/releases?q=lights-v&expanded=true).
