# Working on aeronautic

Guidance for coding agents and contributors changing this repository. To _use_ the libraries in an app, read the skills
each package ships in `packages/<package>/skills/` instead. The rules are those of
[earthkit](https://github.com/Romainlg29/earthkit), so the two read the same; what differs is the format and the releases.

## Layout

- `packages/core`: `@aeronautic/core`, what the others share: one aircraft's flight (`src/Flight.ts`), the atmosphere, a wing
  measured from a model and what it lifts (`src/wing`), the camera shake, the depth capture, the volume pass, glare, the puffs trails are drawn as (`src/puffs`), and the hooks the components are built with (`src/react`).
- `packages/afterburner`: jet and rocket plumes. `src/jet` works the jet out on the CPU, `src/nodes` is the same in TSL,
  `src/material` the march.
- `packages/wing-vapor`: the vapor a wing pulls. `src/field` is the pressure field on
  the CPU, `src/nodes` the same field in TSL, node for node, `src/spray` what the wake lifts off the sea.
- `packages/contrails`: the engines' trails, laid as puffs along the path flown, and in `src/missile` the smoke of
  missiles' motors, drawn as the same puffs.
- `packages/lights`: navigation, anti-collision and landing lights to the airworthiness rule.
- `packages/countermeasures`: decoy flares and chaff.
- `packages/damage`: explosions, and smoke and fire from a hit aircraft. Stylized: its numbers are chosen by eye. `src/hitMap` says which part is hit, from a captured file.
- `packages/signatures`: how visible an aircraft is to radar, infrared and the eye, and what its own airframe hides from its crew: the readers of the capture tools' files.
- `packages/engine-sound`: the engines, the propellers, the rotors and the wind on the airframe, heard: noise made in Web Audio, from where the aircraft was when it left. No files.
- `packages/rotor`: a helicopter's rotor: the blades' blur, the tips' vortices, and the dust or spray the downwash lifts.
  `src/outwash.ts` is the air it moves, `src/dust` the puffs, on the CPU, `src/drawing` the TSL.
- `packages/tires`: the smoke of a touchdown and the spray of a wet runway.
- `packages/gunfire`: muzzle flash, tracers and gun smoke, and in `src/impacts` what the rounds knock out of what they hit. Its numbers are visual estimates, as its design notes say.
- `packages/controls`: a model's moving parts, found and driven. `src/react` has one component a part.
- `packages/flight-model`: the aircraft flown, on the page or in a worker (`src/worker.ts`).
- `packages/hud`: the cockpit's head-up display. `src/symbols` is one file a symbol, `src/HudPen.ts` the strokes they are
  written with, `src/nodes` the collimated drawing of them.
- In each: `src/index.ts` is the vanilla three.js entry, `src/react` the components, `src/physics.ts` the formulas,
  `src/nodes` the TSL, `skills/` the Agent Skills shipped in the npm package, `test/` the unit tests. An export goes in the
  entry that fits what it is for.
- `crates/flight-data` and `crates/flight-capture`: how an aircraft flies, in one file, and the Rust command that works it out
  from a model. Its reader on a page is `readFlightData` in flight-model. See `docs/design/flight-capture.md`.
- `crates/collision-shape` and `crates/collision-capture`: what of an aircraft touches the ground and what it runs into: its
  wheels, the points flat ground can reach, and convex hulls. Its reader on a page is `readCollisionShape` in flight-model. See
  `docs/design/collision-capture.md`.
- `apps/docs`: the docs site (Next.js and Fumadocs, static export). Live examples are files in `examples/`, shown by
  `<Example name="…" />` with every file they import. The guides are written by hand; the Reference pages are written from
  the packages' doc comments by `scripts/reference.ts` before each build, and not committed.
- `apps/playground`: the examples full window, and the scenes the picture checks draw. Published at `/playground/`.
- `docs/design/propellers-and-rotors.md`: the plan for propeller aircraft and helicopters, across the packages.
- `docs/design/<package>.md`: why each package is built as it is: the sources, the measurements, what was tried. Read it before
  changing one, and put long explanations there.
- `crates`: capture tools in Rust, which measure a model ahead of time, and the readers of their files. `airframe` is shared:
  the model loaded and posed, and the GPU. A tool is a pair: `radar-capture`, and `radar-cross-section`, its reader, whose only
  dependency is `signature`, what the two readers share, and gives the same bits as WebAssembly. `packages/signatures`' `src/radar` is that reader in TypeScript, bit for bit.
  `infrared-capture` and `infrared-signature` are the pair for heat, and its `src/infrared` the reader, bit for bit too. `visual-capture` and `visual-signature` are the pair for the eye, and its `src/visual` the reader;
  what the readers share is in its `src/signature`. `blind-spot-capture` and `blind-spots` are the pair for what the pilot and sensors cannot see, and `src/blindSpots` the reader, bit for bit.
  `hit-map-capture` and `hit-map` are the pair for what a round or a fragment hits, and damage's `src/hitMap` its reader, bit for bit too.
  `shape-capture` and `shape` are the pair for the effects, read on a page by core's `readCapture`. Usage:
  [crates/README.md](crates/README.md).
- `tools/oxlint-aeronautic`: the lint rules no published plugin has. Rules in `rules/`, fixtures in `test/`.
- `scripts/migrate`: the script that moves an app to the camelCase names, published with the docs.

## Rules

- WebGPU first, with three's WebGL 2 fallback: node materials and TSL only, no GLSL or `onBeforeCompile`.
- Full names, no abbreviations, camelCase. SI units spelled out: `altitudeMeters`, `airspeedMetersPerSecond`. Angles are
  radians, except where a rule or a rig's metadata speaks in degrees, and the name then says so.
- `protected`, not `#private`, so classes stay extensible. A field another file of the package reads starts with `_`.
- Vanilla is first-class: each component wraps the class it is named after, and holds no physics of its own.
- Composable JSX: the parts of an effect are children, each a flat export named after its parent
  (`<Contrails><ContrailEngine /></Contrails>`). A part takes a `<group>`'s props and `target`. With no children the parent
  draws its `<…Defaults>`; any child replaces them.
- Settings are flat: the same names as props, as the class's options and in `setSettings`, which replaces them all. No
  `air={{ … }}` groups.
- Every component with children has a hook made with core's `createEffectStore`: `useX()` is the class, `useX(selector)` a
  piece of its state or an action. A command is an action, never a counter prop.
- `flight` is always the shared `Flight`, and `flight={null}` ignores it. A prop read once is named `initial…` and warns when
  it changes. Why: [docs/design/core.md](docs/design/core.md).
- A dial is a physical quantity, not an artistic knob, wherever it can be one.
- Every export of an entry point has a JSDoc description and, for a function, class, component or hook, an `@example` that
  compiles on its own. `@internal` marks what our packages share and an app should not use.
- Errors and warnings state the fix (`<ContrailEngine> must sit inside <Contrails>`).
- The libraries make no network request; every URL comes from the app. No dependency beyond the peers.
- A frame allocates nothing and renders nothing in React. For hot paths follow
  [`.claude/skills/optimize-javascript/SKILL.md`](.claude/skills/optimize-javascript/SKILL.md) and
  [`.claude/skills/optimize-webgpu/SKILL.md`](.claude/skills/optimize-webgpu/SKILL.md).
- React Three Fiber 9 and 10 both work. They read a frame priority the opposite way: use `useFrameOrder`.
- One three minor at a time: TSL changes between them.

## Lint

`pnpm lint` (oxlint, type-aware, zero warnings, `.oxlintrc.json`) runs in CI. It holds files to 400 lines of code (200 for
`.tsx`), functions to 60, complexity to 15, depth and parameters to 4. The local plugin adds:

- `no-private-fields`, `no-glsl`, `no-hardcoded-urls` (in `packages/*/src`), `no-dotted-compound-parts`.
- `no-new-in-render`: no `new` inside `useMemo` or `useState`; make the instance with `useInstance`.
- `no-abbreviations`: no `Ms`, `Deg`, `Rad`, `Pos`, `Opts`, `Cfg` or `Btn` in a name.
- `no-object-dictionaries`: a `Map`, not `object[key] = …`.
- `comment-length`: a comment over 3 lines, or a JSDoc description over 6, belongs in `docs/design` with a one-line pointer.
- `no-filler-comments`: no "This function", "Note that", "Simply", no banner lines, no emoji.
- `no-allocation-in-hot-code`: in a function tagged `/** @hot */`, a `useFrame` or `onBeforeRender` callback, and worker
  task files: no literals, spread, closures, array methods, `new Vector3`, template strings or `Math.hypot`. Tag every
  per-frame function `@hot`.

**No file is exempt**: shader builders, examples and tests are held to every rule that is on. Split the file or fix the code
rather than adding an override. When one line cannot be fixed (a signature a third party dictates), disable that line only,
with `oxlint-disable-next-line` and the reason beside it. A new or changed rule needs a fixture and its expected lines
(`pnpm test:lint-plugin`).

### Review checklist for comments

1. Does it say why (a reason, a constraint, a trap, a measurement), never what the next line already says?
2. Would the code read the same without it? Then delete it.
3. Is it still true after this change (names, numbers, behaviour)?
4. Does a long explanation belong in `docs/design`, with a one-line pointer here?
5. Is a public export's description what a user needs, rather than how it works inside?

## Checks

```sh
pnpm fmt                              # oxfmt, the one formatter: 80 columns, double quotes
pnpm build                            # before the typecheck: packages resolve core's types from its dist
pnpm typecheck                        # before the lint: it writes the docs' route types
pnpm lint
pnpm duplication && pnpm dead-code    # jscpd and knip, against baselines that only shrink. Both are empty: keep them so
pnpm test:scripts                     # the release scripts' own tests
pnpm test                             # every package in one Vitest run; in a package, only its own
pnpm validate:skills                  # the skills' frontmatter, size and links
pnpm check:examples                   # every @example and every sample in the skills, against the source
pnpm build:docs
pnpm test:pictures                    # local only: draws each scene in Chromium and compares it with its reference
cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test --release   # crates/. Needs a GPU or a software Vulkan
```

`typecheck`, `check:examples` and the builds' type declarations run tsrs, the Oxc team's Rust port of TypeScript 7, and oxlint
uses its `tsrs-lint` for the type-aware rules. `check:examples` and `scripts/reference.ts` read the comments with
`typescript` itself, through version 7's API (`typescript/sync` and `typescript/ast`). tsdown calls its tsrs support
experimental: when you bump either, compare `dist/**/*.d.ts` with a build on `generator: "tsc"`.

Test files share a worker's modules (`vitest.config.ts`), so a test must undo what it changes outside itself: spies, stubbed
globals, module state. A file that calls `vi.mock` or `vi.resetModules` gets a worker of its own.

`pnpm build` runs one process a package, in the order they depend on each other. tsdown's `workspace` option builds them all
at once, faster, but tsrs then writes `any` for a type inferred from a package that is not built yet, with no error.

CI runs all but the last on every pull request, and builds the docs only when `apps/docs`, a dependency, a package's
`package.json` or a workflow changed. Otherwise it runs `pnpm --filter docs generate`, so run `pnpm build:docs` yourself when
a change to a package could break the site's bundle, such as a worker. Run `pnpm test:pictures` yourself when a change
reaches a shader or a frame's numbers, and look at the pictures it says have changed.

## Keeping the skills current

The skills are part of the public API. When a public name, a default, a prop or a behaviour changes:

1. Update every skill, guide and README that mentions it (`grep -r <name> packages/*/skills apps/docs/content`). Each skill
   lists the files it is derived from under `sources:`.
2. Run `pnpm validate:skills` and `pnpm check:examples`.
3. A new feature an app's developer would ask an agent about gets a section in an existing skill, or a new
   `skills/<task-name>/SKILL.md`: a "Use when…" description, then Setup, Core Patterns, Common Mistakes and Completion, under
   500 lines. List it in the README's table.

## Releases

Each package has its own version and publishes from its own tag: see [RELEASING.md](RELEASING.md). A change to what a
package does adds a changeset (`pnpm changeset`, or `--empty` when users see no difference): see
[.changeset/README.md](.changeset/README.md). `pnpm version-packages` spends them, in a pull request of its own.
Never publish from a local machine, and never push a tag: only the maintainer releases.
