# @aeronautic/signatures

## 1.0.0-beta.0

### Major Changes

- The first version: the readers of `.rcs` and `.infrared` files, and the
  detection ranges, which were in `@aeronautic/core`.
- Ships two agent skills, `read-radar-cross-section` and
  `read-infrared-signature`.

### Minor Changes

- What an aircraft's own airframe hides from its pilot, its radar or its missile
  warning: `readBlindSpots` reads the `.blind` file that the repository's new
  `blind-spot-capture` command writes from a model, and `sees` says whether one of
  them sees in a direction. A new skill, `find-blind-spots`. ([#124](https://github.com/Romainlg29/aeronautic/pull/124))
- How brightly an aircraft shines in the infrared, from any side and at any throttle, speed and altitude: `readInfraredSignature` reads the `.infrared` file that the repository's new `infrared-capture` command writes from a model, `infraredHeat` says how hot a flight is, and `infraredDetectionRangeMeters` how far a seeker finds it. A lookup allocates nothing. ([#109](https://github.com/Romainlg29/aeronautic/pull/109))
- How far away the eye sees an aircraft: `readVisualSignature` reads the `.visual`
  files of the new `visual-capture` command, and `visualLight`, `isVisible`,
  `visualDetectionRangeMeters` and `visualSearchRate` say from where it is seen
  and how soon a pilot notices it, by the sun, the sky and the haze. Ships a third
  agent skill, `read-visual-signature`. ([#127](https://github.com/Romainlg29/aeronautic/pull/127))

### Patch Changes

- The `read-radar-cross-section` skill covers the capture command's `--glass` and `--skins`: panes that the radar sees through, and coats given layer by layer. ([#129](https://github.com/Romainlg29/aeronautic/pull/129))
