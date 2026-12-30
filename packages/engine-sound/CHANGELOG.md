# @aeronautic/engine-sound

## 1.0.0-beta.2

### Minor Changes

- An aircraft's sonic boom can be worked out from its real shape: `readFlightData` gives it as `data.boom` from a `.flight` file captured again with `flight-capture`, and `<EngineSoundBoom shape>`, the `boom` option or `setBoom` take it. Up close each of its shocks is heard, and far off they merge into two. Without a shape, `lengthMeters` and `crossSectionSquareMeters` give much the same boom as before. ([#108](https://github.com/Romainlg29/aeronautic/pull/108))

## 1.0.0-beta.1

### Minor Changes

- Propellers and helicopters' rotors. `<EngineSoundPropeller>` and `<EngineSoundRotor>` inside `<EngineSound>`, or `propellers`, `rotors`, `addPropeller` and `addRotor` without React, play the beat of the blades and the rush of the air off them, from their size, their speed, their thrust and where you are round them. `propellerNoise` and `rotorNoise` in `@aeronautic/engine-sound/physics` are the formulas. ([#101](https://github.com/Romainlg29/aeronautic/pull/101))
- The sonic boom. `<EngineSoundBoom>` inside `<EngineSound>`, or `boom` without React, plays an aircraft's shock wave as it reaches the listener: as strong and as long as its length, its cross-section, its weight, its Mach number and the distance make it. `onBoom` says when, to shake a camera. `<EngineSoundDefaults>` has one; with children of your own, add it. ([#95](https://github.com/Romainlg29/aeronautic/pull/95))

## 1.0.0-beta.0

### Major Changes

- The first version: an aircraft's engines, heard. `<EngineSound>` and its
  `<EngineSoundNozzle>`s make the jet's roar, its crackle and its shocks, and
  the fan's whine, hiss and buzz-saw, from the nozzle, the throttle and the
  flight, with no recordings. The sound arrives late, from where the aircraft
  was, with its Doppler shift and what the air takes. `EngineSound` is the same
  for plain three.js.
- Ships an agent skill, `hear-the-engines`, for a coding agent to read.
