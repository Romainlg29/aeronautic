# @aeronautic/rotor

## 1.0.0-beta.2

### Patch Changes

- The radar cross-section and infrared signature readers are in the new
  `@aeronautic/signatures`, with the same names: import them from there instead of
  `@aeronautic/core`. Core's `@internal` `propellerLoads` and `rotorLoads` are
  gone into flight-model, their only user. The other packages now share with core
  what they each had a copy of. ([#122](https://github.com/Romainlg29/aeronautic/pull/122))

## 1.0.0-beta.1

### Minor Changes

- Draw a propeller: `bladePitchRadians` turns a rotor's blades to its disc, so from a side the coming ones look wide and the
  going ones thin. `seenChord` in `@aeronautic/rotor/physics` is the same formula on the CPU. ([#93](https://github.com/Romainlg29/aeronautic/pull/93))

## 1.0.0-beta.0

### Major Changes

- The first version: a helicopter's rotor, from its disc loading. `<Rotor>`
  draws the blades as the camera's shutter sees them, the tips' vortices where
  they condense, and the dust, sand, snow or sea spray the downwash lifts.
- `rotor.airVelocityAt()` gives the air the rotor moves at a point, for grass
  or a windsock.
- Ships an agent skill, `add-rotor-effects`, for a coding agent to read.
