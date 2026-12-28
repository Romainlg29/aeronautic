# @aeronautic/flight-model

## 1.0.0-beta.2

### Minor Changes

- `readFlightData` reads how an aircraft flies from the 39 kB file that the new `flight-capture` command works out of its model ahead of time. Give it to `buildAircraft` in place of a measured shape. `Aircraft` has a new field, `captured`, which is `null` for a measured one. ([#87](https://github.com/Romainlg29/aeronautic/pull/87))

## 1.0.0-beta.1

### Minor Changes

- Pause every effect in one place, or play them in slow motion: `<EffectClock timeScale={0} />` in React, `effectClock.timeScale` without it. ([#82](https://github.com/Romainlg29/aeronautic/pull/82))

## 1.0.0-beta.0

### Major Changes

- The first version: an aircraft flown by its own shape and its own engines. ([#47](https://github.com/Romainlg29/aeronautic/pull/47))
  Lift, drag and moments come from the wing, tail, fins and control surfaces
  measured off the 3D model, thrust from the exhaust `@aeronautic/afterburner`
  draws, on six axes from subsonic to supersonic, on the page or in a worker.
- It writes the shared flight of `@aeronautic/core`, which the other packages'
  effects and control surfaces follow.
- Ships an agent skill, `fly-an-aircraft`, for a coding agent to read. ([#50](https://github.com/Romainlg29/aeronautic/pull/50))
