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

## The measurements

They are those of `packages/wing-vapor/src/measure`, which [wing-vapor.md](wing-vapor.md) explains, with four differences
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
