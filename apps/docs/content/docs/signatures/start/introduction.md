---
title: Introduction
description: "How visible an aircraft is to a radar and to an infrared seeker, and what its own crew can see."
---

`@aeronautic/signatures` says how far away an aircraft is found, from any side,
and what its own airframe hides from its pilot and sensors. The repository's
`radar-capture`, `infrared-capture` and `blind-spot-capture` commands measure its
3D model once, and the package reads their files on the page, with the same bits as
the Rust readers. It draws nothing: what a radar or a seeker does with the
answer is the app's.

- [Radar cross-section](../../guides/radar-cross-section/)
- [Infrared signature](../../guides/infrared-signature/)
- [Blind spots](../../guides/blind-spots/)
- [The live example](../../examples/signatures/)
