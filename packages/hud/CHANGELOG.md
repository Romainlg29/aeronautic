# @aeronautic/hud

## 1.0.0-beta.0

### Major Changes

- The first version: `<Hud>`, a cockpit's head-up display. A pitch ladder and a
  flight path marker lie on the world, collimated through a combiner glass, with
  the airspeed, altitude, heading, bank and angle of attack round them. Each
  symbol is a component.
- Every symbol takes a `scale`, `chromaticity`, `brightness`, `lineWidthScale`,
  `characterHeightRadians` and `visible`, and has its own shape and layout as
  props. One put beside `<HudDefaults>` takes the place of the default of its
  kind.
- `<HudReadout>`, `<HudTape>`, `<HudText>` and `<HudSymbol>` add your own.
- The glass and the field of view can have round corners, or be discs.
- Ships an agent skill, `add-a-cockpit-hud`, for a coding agent to read.
