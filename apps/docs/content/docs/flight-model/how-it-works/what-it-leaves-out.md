---
title: What it leaves out
description: "Where not to trust it."
---

The lift is good to ten or twenty per cent. The drag is a first estimate, as a
designer makes before a wind tunnel. A
[captured](../../guides/captured-aircraft/) aircraft is checked against two that
wind tunnels measured, a 60 degree delta and the F-16: within ten per cent in
lift and twenty in drag, the camber left out.

- **Between Mach 0.9 and 1.2** it is an interpolation.
- **Past Mach 4** the tables stop, and hold.
- **Deep stalls** have a real aircraft's lift and drag, and less exactly where
  it pushes. **Spins** are bounded, not accurate.
- **The ground** is felt by the wheels, and by the belly, the tail and the wing
  tips only with a [collision shape](../../guides/on-the-ground/#belly-tail-and-wing-tips).
  Nothing breaks, and no wheel locks or bursts. It is a plane under each
  aircraft, with no bumps.
- **Fuel** burns off evenly: the centre of mass stays where it is, and no tank
  sloshes.
- **Stores and open bays** need a [captured](../../guides/captured-aircraft/)
  aircraft, and add no weight.
- **Gusts across the span**: a gust has all of the aircraft at once, and doesn't
  roll it by itself.
- **A bending wing, an inlet that stalls**: none.
- **A canard's** wake over the wing isn't there.
- **Flaps** act where controls finds a surface of that kind. Leading-edge flaps
  move, but change the lift only of a captured aircraft. Split drag rudders
  never do.
- **A propeller's wash** over the wing and the tail, and its pull to one side
  as it meets the air at an angle.
- **A helicopter's body** is a flat plate that drags: no lift from its tail
  plane, and no push of the downwash on it. Its rotor flies as if stalled blades
  still turned freely, so it recovers from a lever held up too long better than a
  real one, and past 0.3 of the tips' speed it takes too little power.
