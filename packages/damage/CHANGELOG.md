# @aeronautic/damage

## 1.0.0-beta.2

### Minor Changes

- Which part of an aircraft is hit, so that damage lands on the right system: `readHitMap` reads the `.hitmap` file that the repository's new `hit-map-capture` command writes from a model. `trace` finds the first part a round reaches and, from there, what is behind it. `burst` says how many of a missile's fragments reach each part, as deep behind the skin as `depthMeters` lets them, and `exposedSquareMeters` how much of each part is seen from a direction. The Rust reader gives the same hits, for a server. ([#125](https://github.com/Romainlg29/aeronautic/pull/125))

## 1.0.0-beta.1

### Minor Changes

- Damage and explosions follow the aircraft's shape, as core's `readCapture` reads it. With `<Damage capture={…}>`, hits are moved onto the skin, and the smoke and the flames run along the wing or the body to where the air leaves it. `onSkin={false}` leaves a point where it is, for a nozzle. `explode({ aircraft: { object, capture } })` sizes the fireball to the aircraft, and its pieces come off its wings and its body. ([#91](https://github.com/Romainlg29/aeronautic/pull/91))

## 1.0.0-beta.0

### Major Changes

- The first version: `<Explosions>`, a stylized flash, fireball and smoke, and
  `<Damage>`, smoke and fire trailing from where an aircraft is hit. Their
  numbers are chosen by eye, not measured.
