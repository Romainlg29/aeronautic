# @aeronautic/gunfire

## 1.0.0-beta.1

### Minor Changes

- Bullet impacts: `<BulletImpacts>`, `useBulletImpacts` and the `BulletImpacts` class draw sparks on metal, dust on soil and splashes on water, where your app says a round hit. `<Gunfire>` takes `stopRound`, to end the rounds that hit something, whether they glow or not: with `tracerEvery={0}` none does. ([#96](https://github.com/Romainlg29/aeronautic/pull/96))

  Tracers look like small bright points rather than glowing tubes: `tracerRadiusMeters` is now 0.012 by default, `tracerCandelas` 200 and `shutterSeconds` 1/250. Slowing the clock shortens their streaks, as a high-speed camera does.

### Patch Changes

- Contrails, missiles' smoke, flares and the lights' glare are drawn for both eyes in a WebXR headset, hidden by what is in front of them. They read the frame's depth, which cannot be read there while it is drawn: the smoke showed through everything, or the frame went black. On a page nothing changes. ([#97](https://github.com/Romainlg29/aeronautic/pull/97))

  Flares' smoke is drawn in the same puffs as missiles' smoke, with its own shadow, in place of a flat ribbon. `quality` has `puffs`, the most along each flare's smoke: 384 at `high`.

  `countermeasures.flares` lists the flares in the air: each one's `position` in the world, its `velocity` and whether it is `lit`.

## 1.0.0-beta.0

### Major Changes

- The first version: muzzle flash, tracers and gun smoke, from `<Gunfire>` and
  `<GunfireMuzzle>`, or the `Gunfire` class without React. Its defaults are
  visual estimates, and every one is a setting.
- Ships an agent skill, `fire-a-gun`, for a coding agent to read.
