# How `@aeronautic/hud` works

The reasons and the measurements behind the code, moved out of its comments. Each section is named where the code points to
it.

## What it is not

It is a display for flying. It has no weapon, lock or seeker symbols. `HudSituation.project` puts a symbol of an app's own on
a point of the world.

## The numbers, and where they are from

| what               | value                    | source                                                                                                                                   |
| ------------------ | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| line width         | 1 mrad at half luminance | [DTIC ADA056944](https://apps.dtic.mil/sti/tr/pdf/ADA056944.pdf), 1.0 ± 0.2; The Avionics Handbook, 0.7 to 1.2                           |
| luminance          | 2400 fL, 8200 cd/m²      | [The Avionics Handbook, chapter 4](http://helitavia.com/avionics/TheAvionicsHandbook_Cap_4.pdf): stroke, 1600 to 2400                    |
| field of view      | 25° by 22°               | [BAE Systems' F-16 DLE HUD](https://www.baesystems.com/dam/jcr:d0c32fed-51e5-40fc-96ef-40c794a15a18/26-C30-01_DLE-HUD_DS_8.5x11in_w.pdf) |
| eye to glass       | 0.3 m                    | The Avionics Handbook: 9.5 to 13.5 inches                                                                                                |
| character's shape  | 14 by 24                 | [MIL-HDBK-87213](https://www.cevians.com/app/uploads/2021/01/MIL-HDBK-87213.pdf), least minutes of arc                                   |
| character spacing  | a third of the height    | DTIC ADA056944                                                                                                                           |
| combiner's passing | 78 to 82 %, not drawn    | The Avionics Handbook                                                                                                                    |

These are estimates of ours:

- The characters are 10 mrad high. The handbook's least is 24 minutes of arc, 7 mrad, which is 5 or 6 pixels on a screen.
- The field's middle is 5° under the boresight, so the flight path at 13° angle of attack is in it.
- The glass is 0.16 m square, tilted 35°: just enough to hold the field from the design eye.
- The colour is 545 nm, from the CIE 1931 spectral locus: a green phosphor's main line, which is all a combiner's narrow
  coating sends back. No source here gives a HUD's chromaticity.
- The approach bracket's 11° to 15° is the F-16's as simulators document it. An app gives its own.
- The layout and the size of each symbol.

## The pen's plane

Everything is written on the plane a unit ahead of the eye, x to the right and y up. A point (x, y) is the direction
(x, y, -1). A straight line in the world stays straight there, so a rung of the ladder is one stroke, whatever the bank.
Near the boresight its unit is a radian. At the field's edge, 16° down, it is 3 % off, which only the symbols that are not
on the world see.

## The strokes, collimated

A corner of a stroke's quad is a direction d. The camera is at e, in the aircraft's axes from the design eye. The ray e + t d
meets the glass, through c with the normal n, at

t = (c - e)·n / (d·n),

and the corner is t d from the camera. The projection needs no more than that and the turn from the aircraft's axes to the
camera's, so the world position of either never reaches the shader. In 32 bits, 1000 km from the origin, it would be good to
6 cm, over a glass 30 cm away. `eye` is worked out on the CPU, in doubles.

The quad's corners lie on the glass, so its depth is the glass's. The depth test is done by hand, against the scene's, as the
other effects do, so that it works in a volume pass.

A stroke is written by a Gaussian spot moved at an even speed. Its light at a point is

exp(-q²/2σ²) · ½ (erf(s/√2σ) + erf((L - s)/√2σ)),

q off the stroke and s along it. The error function is core's, Winitzki's, to 1.3e-4. Being odd, as erf is, it makes two
strokes end to end sum to one with no joint, which a capsule with round caps does not: it doubles the light at each corner of
a character.

Its argument is held to ±8. WGSL lets a function overflow, and SwiftShader then gives NaN: with `tanh`, tried first, a
stroke of 0.18 rad, a wide horizon, was not drawn at all.

A stroke is never thinner than 1.5 pixels, and keeps its peak luminance when it is widened. Keeping its energy instead
would be right for a camera, but would dim the strokes to nothing on a screen, whose pixel is several times what an eye
resolves.

## Each symbol's own style

A stroke has a second attribute, its ink: its red, green and blue over the HUD's luminance, and its width over the HUD's. So
symbols of any colour and width are one draw. The least width is applied after a symbol's own, in the shader.

The pen applies `scale` to what is written about the point it was placed at, and not to that point. So what lies on the world
stays there. The approach bracket's height is two angles, and it divides them by the scale.

A default symbol gives way to one of the same name put on by hand, whichever came first, and comes back when that is taken
off. In React the order effects run in is then of no matter. Two put on by hand both show.

The glass and the field are rounded rectangles, by their signed distance. A corner of half the size is a disc.

## Its own place in the frame

It draws in the scene and not in the nearest `<Volumes>`, unlike the other effects. Volumes are drawn at half resolution, and
a 1 mrad line does not survive it. `pass` draws it in one of its own.

## The ladder

A rung is where an elevation is, about a bearing. That bearing is the flight path's, so the ladder stays round the marker. In
a hard pull the marker leaves the field, and at a steep bank it would take every rung with it. The bearing is then that of
the nearest point still in the field.

## The airspeed

Calibrated airspeed is the speed that gives the measured impact pressure at sea level. Under Mach 1 the pressure is
isentropic. Past it the tube sits behind a normal shock, and Rayleigh's pitot formula gives it. Past the speed of sound at
sea level, that formula has no closed inverse, and is iterated.

## Checked

- The picture check draws the horizon over a ground that runs to it: they coincide.
- The unit tests project a point level with the eye 1000 km ahead, and find it on the horizon's stroke within 0.1 mrad.
