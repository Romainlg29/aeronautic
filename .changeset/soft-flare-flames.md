---
"@aeronautic/countermeasures": minor
"@aeronautic/core": patch
---

A flare's flame is a white-hot head with a short, soft flame that flickers and fades into its smoke, in place of a flat strip some 40 m long. It gets shorter as the flare slows, and it catches and dies down with its glare instead of switching on and off. It looks right from every side, and to both eyes of a headset.

`flare.glowTimeSeconds` is 0.0175 by default, from 0.05: the flame is a quarter as long. `flare` has `riseSeconds` and `fadeSeconds`, and `flameStrength` is in `@aeronautic/countermeasures/physics`. Each of `countermeasures.flares` has its `ageSeconds` and its flame's `radiusMeters`.
