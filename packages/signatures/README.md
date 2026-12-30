# @aeronautic/signatures

How visible an aircraft is to a radar, to an infrared seeker and to the eye, from
any side. The files are captured from its 3D model ahead of time, by the repository's
[`radar-capture`, `infrared-capture` and `visual-capture` commands](https://github.com/Romainlg29/aeronautic/blob/main/crates/README.md),
and read on the page in plain TypeScript.

## Install

```sh
pnpm add @aeronautic/signatures@beta @aeronautic/core@beta three@~0.187
```

Peer dependencies: `@aeronautic/core` and `three` 0.187.x.

## Radar cross-section

`readRadarCrossSection(await response.arrayBuffer())` reads a `.rcs` file: how
large an aircraft looks to a radar, from any side, in each of its states and
bands. A lookup allocates nothing:
[Radar cross-section](https://romainlg29.github.io/aeronautic/docs/signatures/guides/radar-cross-section/).

## Infrared signature

`readInfraredSignature(await response.arrayBuffer())` reads a `.infrared` file:
how brightly an aircraft shines in the infrared, from any side, at the throttle,
speed and altitude it has now:
[Infrared signature](https://romainlg29.github.io/aeronautic/docs/signatures/guides/infrared-signature/).

## Visual signature

`readVisualSignature(await response.arrayBuffer())` reads a `.visual` file: how
far away the eye sees an aircraft, from any side, in the sun, the sky and the
haze it flies in now, and how soon a pilot who scans the sky notices it:
[Visual signature](https://romainlg29.github.io/aeronautic/docs/signatures/guides/visual-signature/).

## Agent skills

The package ships `read-radar-cross-section`, `read-infrared-signature`
and `read-visual-signature` for
coding agents, in `skills/`.
