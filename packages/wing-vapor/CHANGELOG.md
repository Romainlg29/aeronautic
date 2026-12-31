# @aeronautic/wing-vapor

## 1.0.0-beta.2

### Major Changes

- What measures a wing and works out its lift is no longer exported here: import it from `@aeronautic/core`, under the same names. From the main entry, `measureAirframe` and `MeasuredAirframe`. From `/physics`, `planform`, `sweepAt`, `liftSlope`, `polhamus`, `breakdownAngles`, `breakdownFraction`, `liftCoefficient`, `latticeLoading`, `shapePlanform`, `shapeStation`, `stationSpan`, `trapezoidShape`, `SHAPE_STATIONS`, `Planform`, `WingShape` and `WingStation`. From `/nodes`, `WingShape`. ([#121](https://github.com/Romainlg29/aeronautic/pull/121))

### Minor Changes

- The vapor can fly the lift that `flight-capture` worked out: `capturedLift(data)` reads it from a `.flight` file, and `<WingVaporCapture lift>`, the `lift` option or `setLift` take it. Left out, the lift is estimated as before. ([#106](https://github.com/Romainlg29/aeronautic/pull/106))
- The lift, the drag and the vapor are held to what wind tunnels measured. The leading-edge vortices suck as hard as on a real delta wing and burst where they do there, so their vapor is thicker. An aircraft deep in a stall lifts and drags like an F-16. `leadingEdgeSharpness` is 0.5 by default instead of 1, as thin wings keep half of their suction: a hard pull costs less speed. Set it to 1 to have the old drag. `leadingEdgeCoreRadius` is 0.2 by default instead of 0.02 and says how wide the vortex is, no longer how deep. Capture your aircraft again with `flight-capture`: one with a blunt tail had far too much drag past Mach 0.9, a fin had a third of its hold on the wind, and the stick lost its hold on the nose as soon as the wing stalled. The roll that a sideslip makes now levels off past 10°, as measured. ([#113](https://github.com/Romainlg29/aeronautic/pull/113))
- A canard or a tail that overlaps the wing from above is told apart from it in the vapor's shape, and trails its own vapor. A biplane is two wings. It is the same for `captureAirframe` on a page and for `shape-capture`. `DepthView` has a `gap`: the open air between two things one over the other. `flight-capture` lifts each of them by itself faster than sound too. Capture an aircraft with such surfaces again to have it. ([#115](https://github.com/Romainlg29/aeronautic/pull/115))
- `<WingVaporSeaSpray>`, and `SeaSpray` without React: the water a wing's wake tears off the sea in a low pass, from the wing's shape, its lift and how near the water it is. ([#106](https://github.com/Romainlg29/aeronautic/pull/106))
- The vapor and the sea spray sit where the wing really carries its lift, the elevons' and the flaps' included: `flight-capture` now writes it to the `.flight` file, `capturedLift(data).spread` reads it, and `<WingVapor>` takes `pitch`, `roll` and `flaps`, from the flight if it has one. Older `.flight` files still fly the same, with the spread estimated as before: capture the model again to have it. ([#110](https://github.com/Romainlg29/aeronautic/pull/110))

### Patch Changes

- `<CameraShake lift massKilograms>` shakes the camera by the lift that `flight-capture` worked out, from `capturedLift` in `@aeronautic/flight-model`: gusts grow with the wing's real slope at that speed and angle. Left out, it shakes as before. The `LiftTable` type is core's now, and wing-vapor still exports it. ([#107](https://github.com/Romainlg29/aeronautic/pull/107))
- The vapor and the sea spray cost less GPU time. A ray no longer slows down in the clear air round a leading-edge vortex, which is bounded as thin as it is at the apex and only as far past the wing as it fogs. The moisture's patches and the spray are torn with a small noise texture rather than with hashes, so their wisps fall in other places than before. ([#119](https://github.com/Romainlg29/aeronautic/pull/119))
- `flight-capture` handles every layout of wings, tails and fins: ventral fins, three fins or more, winglets, T-tails, V-tails, biplanes, a canard with a tail, and a tail that overlaps the wing from above. Capture your aircraft again to have it. An aircraft with both a canard and a tailplane trails its vapor from the canard, whichever is longer. ([#114](https://github.com/Romainlg29/aeronautic/pull/114))
- The radar cross-section and infrared signature readers are in the new
  `@aeronautic/signatures`, with the same names: import them from there instead of
  `@aeronautic/core`. Core's `@internal` `propellerLoads` and `rotorLoads` are
  gone into flight-model, their only user. The other packages now share with core
  what they each had a copy of. ([#122](https://github.com/Romainlg29/aeronautic/pull/122))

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
- **Breaking:** the `./tsl` entry point is `./nodes`. ([#50](https://github.com/Romainlg29/aeronautic/pull/50))
- **Breaking:** settings are flat, each a prop of its own, and a class takes the
  same names. `setSettings` replaces them all. `airframe`, `air` and
  `look` are gone. ([#52](https://github.com/Romainlg29/aeronautic/pull/52))
- **Breaking:** the phenomena and the capture are children, `<WingVaporCone>`,
  `<WingVaporCapture>` and the others, in place of `effects` and `capture`. ([#52](https://github.com/Romainlg29/aeronautic/pull/52))
- **Breaking:** `source` is `flight`, the shared flight. ([#52](https://github.com/Romainlg29/aeronautic/pull/52))
- **Breaking:** the `WingVapor` class takes the shared flight's signs: a
  sideslip is positive with the air coming from the right, and a roll rate with
  the right wing going down. ([#52](https://github.com/Romainlg29/aeronautic/pull/52))
- Needs three 0.187; it was 0.186. ([#42](https://github.com/Romainlg29/aeronautic/pull/42))
- Inside core's `<Volumes>`, the vapor draws at half resolution, in less than
  half the GPU time. ([#48](https://github.com/Romainlg29/aeronautic/pull/48), [#49](https://github.com/Romainlg29/aeronautic/pull/49))
- Works on React Three Fiber 10 beta as well as 9. ([#45](https://github.com/Romainlg29/aeronautic/pull/45))
- Ships an agent skill, `add-wing-vapor`, for a coding agent to read. ([#50](https://github.com/Romainlg29/aeronautic/pull/50))

### Patch Changes

- Each ray marches only through the parts it crosses, with one shadow lookup a
  sample instead of three, so the vapor is cheaper at full resolution too. Its
  grain and shading differ slightly. ([#46](https://github.com/Romainlg29/aeronautic/pull/46), [#48](https://github.com/Romainlg29/aeronautic/pull/48))

## Earlier versions

See the [GitHub releases](https://github.com/Romainlg29/aeronautic/releases?q=wing-vapor-v&expanded=true).
