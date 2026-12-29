# Propeller aircraft and flyable helicopters

How the libraries go from engines that push with their exhaust to blades that push with the air. It spans packages, so it has
a page of its own.

## The parts, and their order

| part                                          | where                           | state                                      |
| --------------------------------------------- | ------------------------------- | ------------------------------------------ |
| a propeller's and a rotor's thrust and torque | core, `src/blades`, `@internal` | built                                      |
| a propeller's pitched blades, drawn           | rotor, `<RotorBlades>`          | built                                      |
| a propeller's and a rotor's sound             | engine-sound, in `EngineSound`  | built                                      |
| an engine that turns a propeller, flown       | flight-model                    | after its ground and turbulence            |
| a helicopter, flown                           | flight-model                    | after the propeller                        |
| an example of each                            | `apps/docs`                     | with the part of the flight model it flies |

The loads are in core because the flight model, the sound and the rotor's downwash all start from them, and no package may
depend on another but core.

## The section

One section for all: a lift slope of 5.7 a radian with Prandtl and Glauert's rule under Mach 0.8, a stall 0.26 rad past the
angle of no lift, a flat plate after it, and a drag that rises past Mach 0.78. The stall, its spread, what is lifted after it
and the drag's rise are estimates. None was fitted to the measurements below.

## A propeller

Sixteen rings. In each, the blades' lift is set equal to the momentum of the air they draw, with Prandtl's loss at the tip,
and the air drawn by a ring is found by halving. The air is pushed square to its own path, so it swirls:

v_t (Ωr - v_t) = v (V + v), a quadratic with a closed root.

Leaving the swirl out made C_T at 45° and V/nD 1.6 50 % too high; with it, 29 %.

Checked against [NACA report 594](https://ntrs.nasa.gov/citations/19930091669), Table III: the three-bladed propeller C, plan
form 5868-9, on a nacelle. Its blades are given as we give any: one chord, 0.062 of the diameter, and an even twist.

| blade angle | V/nD | C_T, measured | C_T   | C_P, measured | C_P   |
| ----------- | ---- | ------------- | ----- | ------------- | ----- |
| 15°         | 0    | 0.132         | 0.139 | 0.058         | 0.057 |
| 15°         | 0.4  | 0.083         | 0.082 | 0.051         | 0.048 |
| 15°         | 0.6  | 0.050         | 0.038 | 0.037         | 0.029 |
| 25°         | 0    | 0.147         | 0.165 | 0.174         | 0.130 |
| 25°         | 0.8  | 0.104         | 0.102 | 0.106         | 0.100 |
| 25°         | 1.1  | 0.045         | 0.030 | 0.059         | 0.040 |
| 35°         | 0.5  | 0.158         | 0.162 | 0.238         | 0.212 |
| 35°         | 1.3  | 0.105         | 0.113 | 0.164         | 0.171 |
| 45°         | 1    | 0.163         | 0.165 | 0.350         | 0.317 |
| 45°         | 1.6  | 0.144         | 0.186 | 0.305         | 0.355 |
| 45°         | 2    | 0.099         | 0.116 | 0.243         | 0.263 |

Where the blades pull hard it is within a fifth, and the unit test holds it there. The rows outside that are not in the test:

- 45° at V/nD 1.6, C_T 29 % too high: the worst found away from the end of its range.
- Close to the speed where it stops pulling, 15° at 0.6 and 25° at 1.1: 0.012 and 0.015 low, which is a third of the little
  that is left. The even twist does it: with the blades' own twist and chords the same rows are within 0.006.
- 25° standing still, where the blades are half stalled: the power is a quarter too low.

A step of the flight model cannot afford sixteen rings by thirty halvings for each engine. The coefficients depend on the
blades' pitch, V/nD and, past the drag's rise, the tips' Mach number, so they go in a table when the aircraft is built, as
the wings' do.

## A helicopter's rotor

The blade element's integral round a turn, in closed form, with an even inflow: a dozen operations and a halving, so it can
run each step. Its inflow is Glauert's, with 15 % more for the wake's unevenness. The drag of a section is Bailey's,
0.0087 - 0.0216 α + 0.4 α². The thrust is held under C_T/σ = 0.15, as `rotorThrust` in the rotor package is.

Checked against the UH-60A's level flights in
[Yeo, Bousman and Johnson](https://rotorcraft.arc.nasa.gov/Publications/files/Yeo_JAHS2004.pdf), figure 2a, C_W = 0.0065, with
their flat plate of 35.14 ft². Between μ = 0.15 and 0.31 the main rotor takes 75 to 100 % of the engines' measured power,
which has the tail rotor and the gearbox in it. Read off a figure, the points are good to some 3 %.

It is too low outside that: under μ = 0.1, where the wake's unevenness costs more than 15 %, and past 0.31, where the
advancing tips pass their drag rise.

**What it does not hold for yet.** In a descent faster than about half the hover's induced speed, a rotor is in its own
wake, and momentum has no answer. A flown helicopter needs that, and autorotation: a measured curve of the induced
speed goes in with the flight model.

## A helicopter, flown

The plan, not yet built:

- The rotor is an engine whose thrust is along its disc's axis. The stick tilts the disc from the shaft, through a
  first-order lag of 16/(γΩ), a tenth of a second or so, and `flapBackRadians` tilts it back in the wind.
- The lever sets the collective. A governor holds the rotor's speed with the engine's torque, up to its power.
- The tail rotor is the same `rotorLoads`, turned to the side, and the pedals its collective.
- `flyByWire` holds attitude rather than load factor: a helicopter's stick commands an angle.
- The pilot's input grows no new fields: the throttle is the lever.

## The blades, drawn

`<Rotor>` drew flat blades. A propeller's are turned 15° to 45° to the disc, and that is what makes one look like a propeller
from the side: the coming blades show their faces, the going ones their edges.

A point of a blade's chord s from its axis is s (cos θ t + sin θ n), t along its way and n up the shaft. Carried down the line
of sight v onto the disc, it lands at s (cos θ - sin θ (v·t)/(v·n)) along t. So the shutter's sum is unchanged, with the chord
scaled by that. The slope is held under 4, where the disc is a line anyway.

The default pitch is a UH-60's in a hover, 0.17 rad. The rotor's two reference pictures changed by no more than 12 of 255 in a
hundredth of a percent of their pixels.

## The sound

Built, in engine-sound. The formulas and their checks are in its [design notes](engine-sound.md#blades):

- **A propeller's tone** is Gutin's, with Garrick and Watkins' terms for flight
  ([NACA TN 3018](https://ntrs.nasa.gov/citations/19930092212)): each harmonic's pressure from the thrust, the torque
  and a Bessel function of the tips' Mach number.
- **A helicopter's harmonics** are Lowson and Ollerhead's charts, and its **broadband** Schlegel's spectrum, both in
  [NASA TM 80200](https://ntrs.nasa.gov/citations/19800007615). Gutin's falls off far too fast for a rotor, whose loads change
  round the turn.
- It was planned as a class of its own. It is parts of `EngineSound` instead: the path through the air, the output and the
  balance under full scale are one aircraft's, and a turboprop has both a jet and a propeller.
