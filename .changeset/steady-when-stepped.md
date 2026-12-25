---
"@aeronautic/core": patch
---

`Flight.track` reads a steady airspeed when physics steps slower or faster than the screen draws. It swung by 15 % at 144 Hz over 60 Hz physics.
