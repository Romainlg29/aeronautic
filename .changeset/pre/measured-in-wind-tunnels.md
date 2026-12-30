---
"@aeronautic/wing-vapor": minor
"@aeronautic/flight-model": minor
---

The lift, the drag and the vapor are held to what wind tunnels measured. The leading-edge vortices suck as hard as on a real delta wing and burst where they do there, so their vapor is thicker. An aircraft deep in a stall lifts and drags like an F-16. `leadingEdgeSharpness` is 0.5 by default instead of 1, as thin wings keep half of their suction: a hard pull costs less speed. Set it to 1 to have the old drag. `leadingEdgeCoreRadius` is 0.2 by default instead of 0.02 and says how wide the vortex is, no longer how deep. Capture your aircraft again with `flight-capture`: one with a blunt tail had far too much drag past Mach 0.9, a fin had a third of its hold on the wind, and the stick lost its hold on the nose as soon as the wing stalled. The roll that a sideslip makes now levels off past 10°, as measured.
