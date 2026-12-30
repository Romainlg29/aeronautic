---
title: Introduction
description: "How visible an aircraft is to a radar and to an infrared seeker."
---

`@aeronautic/signatures` says how far away an aircraft is found, from any side.
The repository's `radar-capture` and `infrared-capture` commands measure its 3D
model once, and the package reads their files on the page, with the same bits as
the Rust readers. It draws nothing: what a radar or a seeker does with the
answer is the app's.

- [Radar cross-section](../../guides/radar-cross-section/)
- [Infrared signature](../../guides/infrared-signature/)
- [The live example](../../examples/signatures/)
