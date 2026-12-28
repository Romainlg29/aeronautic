---
"@aeronautic/core": minor
---

`readRadarCrossSection` reads a `.rcs` file of the `radar-capture` command on the page, with no WebAssembly: how large an aircraft looks to a radar, from any side. `radarDetectionRangeMeters` says how far away a radar finds it, and `radarFlickerSquareMeters` draws one scan of a flickering echo. All give the same bits as the Rust reader.
