# How `shape-capture` works

`crates/shape-capture` measures an aircraft's model on a GPU, once, and writes what the effects need to a file.
`crates/shape` is that file, for Rust, and `readCapture` of `@aeronautic/core` reads it on a page.

## Why ahead of time

`<WingVaporCapture object={…}>` measures the model on every page that shows it. On the docs' fighter, 188 000 triangles
in Node on a cloud machine, that is 190 ms of a core at 128 pixels, spread over the frames, for each aircraft that flies.
Reading a file is 4 µs and allocates a few objects.

A page's budget also keeps its pixels large: 13 cm on a fighter. An edge is drawn as wide as the pixels it touches, so the
leading edge it finds is 13 cm ahead of the one found at 2048 pixels, on average, and up to 20 cm. The captured shape is
measured at 8 mm.

## The views

Three pairs of orthographic views, as `captureViews` takes them: the nearest and the furthest surface along each axis. Each
is a depth-only pass, `Less` for the nearest and `Greater` for the furthest, on `Depth32Float`. The triangles' sides are
drawn again as lines: a triangle seen edge on covers no pixel's centre, and a thin wing seen from ahead is only such
triangles. The box is drawn between depths of 0.25 and 0.75, so what stays at the cleared 0 or 1 is nothing.

At 256 pixels the views were compared with `captureViews` on the fighter: of 30 100 covered pixels, 132 are covered in only
the page's and 25 in only the GPU's, all on outlines.

| pixels | views and measures, software GPU | leading edge 44 % of the way out |
| ------ | -------------------------------- | -------------------------------- |
| 128    | 0.50 s                           | -1.22 m                          |
| 512    | 0.47 s                           | -1.13 m                          |
| 1024   | 0.50 s                           | -1.11 m                          |
| 2048   | 0.54 s                           | -1.11 m                          |
| 4096   | 0.89 s                           | -1.10 m                          |

2048 is the default: twice as many move the edges by 3 mm. No real GPU was at hand to time.

## One thing over another

Two surfaces a pixel cannot tell a wing with a tail under it from a thick wing. So each deep pixel of the view from above is
looked for in the view from the side, height by height, and then in the one from ahead: a height where either sees past it is
out in the air. Its tallest stretch, of at least 1.5 % of the aircraft's length, is a gap. Only then are the triangles there drawn once more, for
what is nearest to the gap from under and from over. `airGap.ts` and `gap.rs` do the same.

- **Ahead is the second choice, and has to lead out.** A duct open at both ends is seen through from ahead. The air has to go on at the same
  height, out along the span, until nothing is over it. So the two wings of a box wing, closed at the tips, are read as one.
- **A pod is no wing**: what is over the wing or under it counts if it is thinner than a fifth of its chord.
- **Nor is a track or an intake's lip**: it has to go on for a fifth of the half span.
- **Of two wings as long as each other the higher is the wing**, to 5 % of the chord. Else a pixel would pick another at each station.
- **A second surface with half the wing's area is another wing**, wherever it is. It is written as a canard, which lifts as hard
  for its area. As a tailplane it would lift an eighth of that.

The fighter has 84 such pixels of 5 700 at 128, at its canopy, its intakes' lips and its ailerons. None is a surface, so its
wing is the same to the bit, and three stations of its body lose the air under a lip. Looking for them takes a page 1 to 2 ms and
drawing them about 20 ms, over several frames. The file is no larger, and an effect does no more work.

### Why only one second surface

A canard and a tailplane are both seen, and only the canard is kept. The tailplane's vortices were tried in its place, over 48
moments of flight for each of two sizes, from 90 to 220 m/s, 1 to 9 g and 70 to 99 % of humidity, with its lift estimated. None fogged, where the canard did in 21
and 24. With the lift of a captured aircraft it did in one of 36: at 220 m/s, 95 %, 0.25 rad and the stick all the way back, for 3.6 m behind a tube
17 cm wide. A third pair of vortices would cost its uniforms and a branch at every step of the march, and a new version of the file,
to draw that.

## The measurements

They are those of `packages/core/src/wing/measure`, which [core.md](core.md#from-six-depth-views-to-a-wing-and-a-body) explains, with four differences
that finer views need. The TypeScript, run at 1024 pixels on the same fighter, puts the wing's root on the centreline.

- **Metres, not pixels.** Clear air between a wing and a tailplane was a gap of 1.5 pixels. At 8 mm a pixel, the gap ahead
  of a flap is one. It is now 1.5 / 128 of the aircraft's length whatever the pixels are, and so is the least chord of a
  canard.
- **Five rows a station**, over the middle half of its share of the span, and their median: one row 8 mm wide can fall in a
  slot or on an aerial.
- **A leap counts for each metre.** Inboard of a nacelle, the leading edge is compared with the last station outboard of
  it, over the whole distance between them.
- **A wing that resumes has to meet a body.** Going inboard, a nacelle is a break after which the wing carries on. The
  middle of a blended body, under its canopy or over an open bay, can be as thin for its length as a wing. If no body
  follows, the last break was the body.

The body's table is new: the cross-section's area, the half width and the lowest and highest point at 64 stations along
what is inboard of the wing's root.

## What to leave out

What the model hides by itself (`visible_default: false` in a node's extras), or has on the
ground only (`on_ground: true`), is left out. Play the clip that raises the
landing gear, and do not leave its doors out: without them the bays are holes, seen from below to the inside of the upper
skin, and the body measures as if it had no thickness there.

The docs' fighter, as the tests read it:

```sh
cargo run --release --bin shape-capture -- apps/docs/public/fighter.glb \
  --play ANIM_Gear_Retract=1 --without 'PYLON_*' \
  --output packages/wing-vapor/test/fixtures/fighter.shape
```

## The file

Little endian, in words of four bytes, with nothing packed: a page makes a `Float32Array` over each table, in place. JSON of
the same tables is as long and has to be parsed, and 16-bit numbers would save 1 kB and need decoding. Lengths are metres
in the canonical frame: x aft, y up, z along the left wing.

| word | words  | what                                                                              |
| ---- | ------ | --------------------------------------------------------------------------------- |
| 0    | 1      | `ASHP`                                                                            |
| 1    | 1      | version, 1                                                                        |
| 2    | 1      | the file's length in bytes                                                        |
| 3    | 1      | the model file's 32-bit FNV-1a hash                                               |
| 4    | 2      | stations of the wing and of the body, 64 each                                     |
| 6    | 1      | engines                                                                           |
| 7    | 1      | second surface: 0 none, 1 canard, 2 tail                                          |
| 8    | 9      | the frame on the model: origin, forward, up                                       |
| 17   | 6      | the box: least corner, greatest corner                                            |
| 23   | 13     | the fitted wing and body, in the order of `Dials`                                 |
| 36   | 5      | the second surface: semispan, tip's leading edge, tip's chord, tip's height, area |
| 41   | 3      | the wing's semispan, a pixel's side, a spare                                      |
| 44   | 5 × 64 | the wing: leading edge, chord, mid-plane's height, thickness over chord, loading  |
| 364  | 4 × 64 | the body: area, half width, bottom, top                                           |
| 620  | 3 each | the engines' exhausts                                                             |

A twin takes 2 504 bytes. A change of layout raises the version, and both readers refuse any other.
