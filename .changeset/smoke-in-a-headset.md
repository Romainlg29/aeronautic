---
"@aeronautic/countermeasures": minor
"@aeronautic/core": minor
"@aeronautic/contrails": minor
"@aeronautic/lights": patch
"@aeronautic/gunfire": patch
---

Contrails, missiles' smoke, flares and the lights' glare are drawn for both eyes in a WebXR headset, hidden by what is in front of them. They read the frame's depth, which cannot be read there while it is drawn: the smoke showed through everything, or the frame went black. On a page nothing changes.

Flares' smoke is drawn in the same puffs as missiles' smoke, with its own shadow, in place of a flat ribbon. `quality` has `puffs`, the most along each flare's smoke: 384 at `high`.

`countermeasures.flares` lists the flares in the air: each one's `position` in the world, its `velocity` and whether it is `lit`.
