# aeronautic

[![CI](https://github.com/Romainlg29/aeronautic/actions/workflows/ci.yml/badge.svg)](https://github.com/Romainlg29/aeronautic/actions/workflows/ci.yml)
[![MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

Physically based **aircraft effects** for **three.js** and **React Three
Fiber**, raymarched in TSL for WebGPU. Describe the engine, the airframe and
the day: the look comes out of them.

**[Docs and live examples](https://romainlg29.github.io/aeronautic/)**

| Package                                                          | npm                                                                                                                                | What it draws                                                        |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| [`@aeronautic/afterburner`](packages/afterburner#readme)         | [![npm](https://img.shields.io/npm/v/@aeronautic/afterburner/beta)](https://www.npmjs.com/package/@aeronautic/afterburner)         | Jet afterburners and rocket exhaust plumes                           |
| [`@aeronautic/wing-vapor`](packages/wing-vapor#readme)           | [![npm](https://img.shields.io/npm/v/@aeronautic/wing-vapor/beta)](https://www.npmjs.com/package/@aeronautic/wing-vapor)           | Vortex trails, shock vapor and the vapor cone a wing pulls in air    |
| [`@aeronautic/contrails`](packages/contrails#readme)             | [![npm](https://img.shields.io/npm/v/@aeronautic/contrails/beta)](https://www.npmjs.com/package/@aeronautic/contrails)             | Engine contrails that form, sink, spread and persist as the day says |
| [`@aeronautic/lights`](packages/lights#readme)                   | [![npm](https://img.shields.io/npm/v/@aeronautic/lights/beta)](https://www.npmjs.com/package/@aeronautic/lights)                   | Navigation, anti-collision, landing and taxi lights, to the rule     |
| [`@aeronautic/countermeasures`](packages/countermeasures#readme) | [![npm](https://img.shields.io/npm/v/@aeronautic/countermeasures/beta)](https://www.npmjs.com/package/@aeronautic/countermeasures) | Decoy flares that burn and fall as their grain and drag say          |
| [`@aeronautic/tires`](packages/tires#readme)                     | [![npm](https://img.shields.io/npm/v/@aeronautic/tires/beta)](https://www.npmjs.com/package/@aeronautic/tires)                     | Tire smoke at touchdown, and the spray of a wet runway               |
| [`@aeronautic/rotor`](packages/rotor#readme)                     | [![npm](https://img.shields.io/npm/v/@aeronautic/rotor/beta)](https://www.npmjs.com/package/@aeronautic/rotor)                     | A helicopter's blades, tip vortices, and the dust or spray it lifts  |
| [`@aeronautic/engine-sound`](packages/engine-sound#readme)       | [![npm](https://img.shields.io/npm/v/@aeronautic/engine-sound/beta)](https://www.npmjs.com/package/@aeronautic/engine-sound)       | Nothing: engines and blades, heard, with the crackle and the delay   |
| [`@aeronautic/gunfire`](packages/gunfire#readme)                 | [![npm](https://img.shields.io/npm/v/@aeronautic/gunfire/beta)](https://www.npmjs.com/package/@aeronautic/gunfire)                 | Muzzle flash, tracers, gun smoke and impacts, to visual estimates    |
| [`@aeronautic/damage`](packages/damage#readme)                   | [![npm](https://img.shields.io/npm/v/@aeronautic/damage/beta)](https://www.npmjs.com/package/@aeronautic/damage)                   | Stylized explosions, and smoke and fire from a hit aircraft          |
| [`@aeronautic/controls`](packages/controls#readme)               | [![npm](https://img.shields.io/npm/v/@aeronautic/controls/beta)](https://www.npmjs.com/package/@aeronautic/controls)               | Control surfaces, gear, nozzles and thrust vectoring on a model      |
| [`@aeronautic/flight-model`](packages/flight-model#readme)       | [![npm](https://img.shields.io/npm/v/@aeronautic/flight-model/beta)](https://www.npmjs.com/package/@aeronautic/flight-model)       | Nothing: it flies the aircraft, from its model and its engines       |
| [`@aeronautic/hud`](packages/hud#readme)                         | [![npm](https://img.shields.io/npm/v/@aeronautic/hud/beta)](https://www.npmjs.com/package/@aeronautic/hud)                         | A cockpit's head-up display, lying on the world as a real one does   |
| [`@aeronautic/signatures`](packages/signatures#readme)           | [![npm](https://img.shields.io/npm/v/@aeronautic/signatures/beta)](https://www.npmjs.com/package/@aeronautic/signatures)           | Nothing: how visible an aircraft is, and what its crew can see       |
| [`@aeronautic/core`](packages/core#readme)                       | [![npm](https://img.shields.io/npm/v/@aeronautic/core/beta)](https://www.npmjs.com/package/@aeronautic/core)                       | The shared flight, the atmosphere and the depth capture              |

> **1.0 is in beta.** Install with `@beta`, as below. Without it you get the last
> 0.x, whose names are not the ones here: the
> [upgrade guide](https://romainlg29.github.io/aeronautic/docs/core/guides/upgrading/)
> has the way over. Something can still change before 1.0.0.

Each installs on its own, with the same peers: `@aeronautic/core`, `three`
0.187, plus `react` 19 and `@react-three/fiber` 9 (or 10) for the components
in each package's `/react` entry. The package roots are plain three.js, with no
React. Each release supports one three minor, because TSL changes between
them. The effects need three's `WebGPURenderer`, which falls back to WebGL 2 by
itself; in R3F, `gl={webgpuGl()}` from `@aeronautic/core/react` makes one (`renderer={webgpuGl()}` on
React Three Fiber 10).
They don't run on the classic `WebGLRenderer`.

There are also command line tools in Rust that measure a model ahead of time, for an app to read
while it runs: its **radar cross-section**, its **infrared signature**, its **visibility to the eye**, its **blind spots**, its **shape** for the effects, and **how it flies**. The packages read the
files on the page, with no WebAssembly: see [crates](crates/README.md).

## Afterburner

![A twin-engined fighter banking, both afterburners lit, rendered with @aeronautic/afterburner](.github/assets/afterburner.gif)

Realistic **jet engine afterburner** and **rocket exhaust plumes**, with
shock diamonds (Mach diamonds), heat haze, soot and eddies. Every plume in a
batch is one instanced draw.

```bash
pnpm add @aeronautic/afterburner@beta @aeronautic/core@beta three@~0.187 @react-three/fiber
```

`<Afterburner>` is a group where a nozzle sits. The plume streams out along the
group's local **+Z**, aft of a model that flies along -Z, and every distance is in metres:

```tsx
import { Canvas } from "@react-three/fiber";
import { Afterburner } from "@aeronautic/afterburner/react";
import { webgpuGl } from "@aeronautic/core/react";

export const App = () => (
  <Canvas gl={webgpuGl()}>
    <Afterburner preset="afterburner" nozzleRadiusMeters={0.5} />
  </Canvas>
);
```

Seven presets, from a fighter's reheat to a methalox booster, and physical
settings in SI units: the plume's length and its shock spacing come out of them.
Sit it on any node of a loaded model with `target`, shape the exit, and drive
the throttle every frame through a ref.

[Afterburner docs](https://romainlg29.github.io/aeronautic/docs/afterburner/start/introduction/)
· [README](packages/afterburner/README.md)
· [How the plume works](https://romainlg29.github.io/aeronautic/docs/afterburner/how-it-works/the-plume/)

## Wing vapor

![A delta fighter in a hard pull, trailing vapor from both wingtips and over the wing, rendered with @aeronautic/wing-vapor](.github/assets/wing-vapor.gif)

The vapor a wing pulls out of humid air: **tip vortex trails** that follow the
flight path, **leading-edge vortices** over a swept wing, **shock vapor** over
the wing and the **vapor cone** near Mach one. Nothing is drawn to a shape: it
works out the pressure round the aircraft from its planform, its airspeed and
its angle of attack, and expands the day's moist air through it.

```bash
pnpm add @aeronautic/wing-vapor@beta @aeronautic/core@beta three@~0.187 @react-three/fiber
```

Put `<WingVapor>` at the aircraft's reference point. It can measure the
planform off the model itself:

```tsx
import { useLoader } from "@react-three/fiber";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {
  WingVapor,
  WingVaporCapture,
  WingVaporDefaults,
} from "@aeronautic/wing-vapor/react";

export const Jet = () => {
  const { scene } = useLoader(GLTFLoader, "/jet.glb");

  return (
    <group>
      <primitive object={scene} />
      <WingVapor
        airspeedMetersPerSecond={170}
        angleOfAttackRadians={0.35}
        altitudeMeters={300}
        relativeHumidity={0.9}
      >
        <WingVaporCapture object={scene} />
        <WingVaporDefaults />
      </WingVapor>
    </group>
  );
};
```

[Wing vapor docs](https://romainlg29.github.io/aeronautic/docs/wing-vapor/start/introduction/)
· [README](packages/wing-vapor/README.md)
· [How the vapor forms](https://romainlg29.github.io/aeronautic/docs/wing-vapor/how-it-works/the-air/)

## Contrails

![A delta fighter cruising at the tropopause, a contrail forming behind each engine and merging into one, rendered with @aeronautic/contrails](.github/assets/contrails.gif)

The **condensation trails** an aircraft's engines leave at altitude. Each
forms where its exhaust has cooled past water saturation, freezes, is drawn
round the wake's vortices and sunk with them, and spreads as it mixes. Whether
it forms is the **Schmidt–Appleman criterion** for the day and the engines;
whether it lasts is the air's **humidity over ice**.

```bash
pnpm add @aeronautic/contrails@beta @aeronautic/core@beta three@~0.187 @react-three/fiber
```

Put `<Contrails>` at the aircraft's reference point, with an engine for each
trail:

```tsx
import { ContrailEngine, Contrails } from "@aeronautic/contrails/react";

export const Jet = () => (
  <group>
    <JetModel />
    <Contrails
      massKilograms={20_000}
      spanMeters={14}
      airspeedMetersPerSecond={250}
      altitudeMeters={11_000}
      relativeHumidity={0.66}
    >
      <ContrailEngine position={[-0.75, 0.05, 7]} />
      <ContrailEngine position={[0.75, 0.05, 7]} />
    </Contrails>
  </group>
);
```

The same package draws **missile smoke**: `<MissileSmoke>` once round the
missiles, and a `<MissileMotor>` in each. What the motor burns sets how dense
its trail is, and the trail stays in the air once the missile is gone. See
[Missile smoke](https://romainlg29.github.io/aeronautic/docs/contrails/guides/missile-smoke/).

[Contrails docs](https://romainlg29.github.io/aeronautic/docs/contrails/start/introduction/)
· [README](packages/contrails/README.md)
· [How they form](https://romainlg29.github.io/aeronautic/docs/contrails/how-it-works/forming/)

## Lights

![A delta fighter on the apron at night, its strobes flashing and its red beacon lit, the navigation lights handing over to the white tail light as the camera goes round, rendered with @aeronautic/lights](.github/assets/lights.gif)

The **lights** the airworthiness rules give an aircraft, as the eye sees them
at night and at range. The navigation lights over their arcs and with their
intensities (**CS/FAR 25.1385–1397**), the anti-collision lights flashing at
their **Blondel–Rey** effective intensity, the landing and taxi beams lighting
the ground and showing in the air, and the **glare** the eye spreads round
each, dimmed and reddened by the day's haze.

```bash
pnpm add @aeronautic/lights@beta @aeronautic/core@beta three@~0.187 @react-three/fiber
```

Put `<Lights>` at the aircraft's reference point, with its lights:

```tsx
import {
  AntiCollisionLight,
  LandingLight,
  Lights,
  NavigationLight,
} from "@aeronautic/lights/react";

export const Jet = () => (
  <group>
    <JetModel />
    <Lights visibilityMeters={4000}>
      <NavigationLight side="left" position={[-6.8, -0.27, 4.46]} />
      <NavigationLight side="right" position={[6.8, -0.27, 4.46]} />
      <NavigationLight side="aft" position={[0, 0.03, 6.71]} />
      <AntiCollisionLight color="white" position={[0, 0.47, 3.7]} />
      <LandingLight lamp="taxi" position={[0, -1.3, -6.2]} />
    </Lights>
  </group>
);
```

[Lights docs](https://romainlg29.github.io/aeronautic/docs/lights/start/introduction/)
· [README](packages/lights/README.md)
· [How it works](https://romainlg29.github.io/aeronautic/docs/lights/how-it-works/the-rule/)

## Countermeasures

![A delta fighter at night letting a program of flares go under its tail, each flame streaking back in the airstream and lighting the haze as it falls behind, rendered with @aeronautic/countermeasures](.github/assets/countermeasures.gif)

**Decoy flares**, an MJU-7 class cartridge by default. Its grain of
magnesium, Teflon and Viton burns from every face at the composition's
**measured rate**, gone in about three seconds; its flame is the light that
burn gives, a few hundred thousand candela at **2100 K**; its drag slows it
from the aircraft's speed within a second, and it falls behind and below.
Each leaves its **smoke**, spreading in the air's turbulence. The dispensers
fire to a **program**, bursts and salvos, taking turns, of flares or
**chaff**: 3.7 million aluminised dipoles torn into a cloud in a fifth of a
second, sinking at a fifth of a metre a second where it was let go, glittering in
the sun and flashing at its reflection.

```bash
pnpm add @aeronautic/countermeasures@beta @aeronautic/core@beta three@~0.187 @react-three/fiber
```

Put `<Countermeasures>` at the aircraft's reference point, and fire it:

```tsx
import {
  Countermeasures,
  CountermeasuresDispenser,
  type CountermeasuresHandle,
} from "@aeronautic/countermeasures/react";
import type { Ref } from "react";

// `flares.current?.fire()` lets the program go
export const Jet = ({ flares }: { flares: Ref<CountermeasuresHandle> }) => (
  <group>
    <JetModel />
    <Countermeasures ref={flares} airspeedMetersPerSecond={250}>
      <CountermeasuresDispenser position={[-1, -0.57, 5]} />
      <CountermeasuresDispenser position={[1, -0.57, 5]} />
    </Countermeasures>
  </group>
);
```

[Countermeasures docs](https://romainlg29.github.io/aeronautic/docs/countermeasures/start/introduction/)
· [README](packages/countermeasures/README.md)
· [How it works](https://romainlg29.github.io/aeronautic/docs/countermeasures/how-it-works/the-grain/)

## Gun fire

The **muzzle flash**, the **tracers** and the **smoke** of an aircraft's gun, and
the **sparks**, **dust** and **splashes** where its rounds hit.
Unlike the rest, its numbers are **visual estimates**, chosen by eye, and each
is a setting.

```bash
pnpm add @aeronautic/gunfire@beta @aeronautic/core@beta three@~0.187 @react-three/fiber
```

Put `<Gunfire>` at the aircraft's reference point, and hold its trigger with
`start()` and `stop()`:

```tsx
import {
  Gunfire,
  GunfireMuzzle,
  type GunfireHandle,
} from "@aeronautic/gunfire/react";
import type { Ref } from "react";

export const Jet = ({ gun }: { gun: Ref<GunfireHandle> }) => (
  <group>
    <JetModel />
    <Gunfire ref={gun} airspeedMetersPerSecond={250}>
      <GunfireMuzzle position={[1.45, 0.4, -3.2]} />
    </Gunfire>
  </group>
);
```

[Gun fire docs](https://romainlg29.github.io/aeronautic/docs/gunfire/start/introduction/)
· [README](packages/gunfire/README.md)
· [How it's drawn](https://romainlg29.github.io/aeronautic/docs/gunfire/how-it-works/drawing-it/)

## Flight model

The aircraft, **flown by its own shape and engines**. The wing, the tail, the
fins and the control surfaces are measured off the model; the thrust is the
momentum of the exhaust the afterburner draws, its mixture included; and the
nozzles turn the aircraft as they turn the plume. Lift, drag and moments at
subsonic, transonic and supersonic speeds, on six axes, on the page's thread or
in a worker.

[Flight model docs](https://romainlg29.github.io/aeronautic/docs/flight-model/start/introduction/)
· [README](packages/flight-model/README.md)
· [How it works](https://romainlg29.github.io/aeronautic/docs/flight-model/how-it-works/the-forces/)

## Rotor

A **helicopter's rotor**, from its disc loading: the blades as the camera's
shutter sees them, the vortex off each tip where the air is moist enough to
condense, and the dust, sand, snow or sea spray the downwash lifts as it runs
out along the ground.

```bash
pnpm add @aeronautic/rotor@beta @aeronautic/core@beta three@~0.187 @react-three/fiber
```

```tsx
import { Rotor } from "@aeronautic/rotor/react";

// At the hub, in the model's frame. The ground is at the world's y = 0
export const Helicopter = () => (
  <group position={[0, 6, 0]}>
    <HelicopterModel />
    <Rotor position={[0, 3.8, 0]} massKilograms={8000} surface="dust" />
  </group>
);
```

[Rotor docs](https://romainlg29.github.io/aeronautic/docs/rotor/start/introduction/)
· [README](packages/rotor/README.md)
· [How it works](https://romainlg29.github.io/aeronautic/docs/rotor/how-it-works/the-downwash/)

## Engine sound

The engines, **heard**, with no recordings: the noise of the jet, its shocks
and its crackle, and the fan's whine and buzz-saw, worked out from the nozzle,
the throttle and the airspeed as **NASA's** prediction methods have them, and
made in Web Audio. It arrives **late**, from where the aircraft was when it left,
its pitch falling as it goes by and its highs lost to the air.

```bash
pnpm add @aeronautic/engine-sound@beta @aeronautic/core@beta three@~0.187 @react-three/fiber
```

Put `<EngineSound>` at the aircraft's reference point, with its engines:

```tsx
import { EngineSound, EngineSoundNozzle } from "@aeronautic/engine-sound/react";

export const Jet = ({ throttle }: { throttle: number }) => (
  <group>
    <JetModel />
    <EngineSound throttle={throttle}>
      <EngineSoundNozzle position={[-0.75, 0, 7]} />
      <EngineSoundNozzle position={[0.75, 0, 7]} />
    </EngineSound>
  </group>
);
```

[Engine sound docs](https://romainlg29.github.io/aeronautic/docs/engine-sound/start/introduction/)
· [README](packages/engine-sound/README.md)
· [How it works](https://romainlg29.github.io/aeronautic/docs/engine-sound/how-it-works/the-jet/)

## Damage

![An explosion from its flash to its last smoke, and a jet trailing smoke and fire, rendered with @aeronautic/damage](.github/assets/damage.png)

**Explosions**, with a flash, a fireball and the smoke it leaves, and
**smoke and fire** trailing from wherever an aircraft is hit. The one package
here that is stylized: its numbers are chosen by eye, and are all settings.

```bash
pnpm add @aeronautic/damage@beta @aeronautic/core@beta three@~0.187 @react-three/fiber
```

[Damage docs](https://romainlg29.github.io/aeronautic/docs/damage/start/introduction/)
· [README](packages/damage/README.md)
· [How it works](https://romainlg29.github.io/aeronautic/docs/damage/how-it-works/drawing-it/)

## Tires

**The smoke of a touchdown and the spray of a wet runway.** The runway spins a wheel
up in a tenth of a second, and the rubber that costs follows from its inertia and the
landing speed. On water each tire throws up what is in its way, as drops and
mist, and hydroplanes above the speed its pressure sets.

```sh
pnpm add @aeronautic/tires@beta @aeronautic/core@beta three@~0.187 @react-three/fiber
```

[Tires docs](https://romainlg29.github.io/aeronautic/docs/tires/start/introduction/)
· [README](packages/tires/README.md)
· [How it works](https://romainlg29.github.io/aeronautic/docs/tires/how-it-works/the-smoke/)

## Head-up display

A cockpit's **HUD**, collimated: a pitch ladder on the real horizon, the
**flight path marker** on what the aircraft will fly into, and the airspeed,
altitude, heading and bank round them. The symbols stay on the world as the
head moves, and show only through the glass.

```bash
pnpm add @aeronautic/hud@beta @aeronautic/core@beta three@~0.187 @react-three/fiber
```

[Head-up display docs](https://romainlg29.github.io/aeronautic/docs/hud/start/introduction/)
· [README](packages/hud/README.md)
· [How it works](https://romainlg29.github.io/aeronautic/docs/hud/how-it-works/collimation/)

## Agent skills

Every package ships [Agent Skills](https://agentskills.io), versioned with the code, their samples typechecked in CI. Wire
them into your coding agent with [TanStack Intent](https://github.com/TanStack/intent):

```sh
npx @tanstack/intent@latest install   # once per project
npx @tanstack/intent@latest list      # the skills of the installed packages
npx @tanstack/intent@latest load @aeronautic/afterburner#add-engine-plumes
```

Without it, point your agent at
`node_modules/@aeronautic/<package>/skills/<name>/SKILL.md`.

| Package                                                          | Skills                                                                                              |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| [`@aeronautic/signatures`](packages/signatures/skills)           | `read-radar-cross-section`, `read-infrared-signature`, `read-visual-signature`, `find-blind-spots`  |
| [`@aeronautic/core`](packages/core/skills)                       | `share-one-flight`, `shake-the-camera`, `draw-volumes`, `upgrade-names`                             |
| [`@aeronautic/afterburner`](packages/afterburner/skills)         | `add-engine-plumes`                                                                                 |
| [`@aeronautic/wing-vapor`](packages/wing-vapor/skills)           | `add-wing-vapor`                                                                                    |
| [`@aeronautic/contrails`](packages/contrails/skills)             | `add-contrails`, `add-missile-smoke`                                                                |
| [`@aeronautic/lights`](packages/lights/skills)                   | `light-an-aircraft`                                                                                 |
| [`@aeronautic/countermeasures`](packages/countermeasures/skills) | `fire-flares-and-chaff`                                                                             |
| [`@aeronautic/gunfire`](packages/gunfire/skills)                 | `fire-a-gun`                                                                                        |
| [`@aeronautic/damage`](packages/damage/skills)                   | `add-explosions-and-damage`                                                                         |
| [`@aeronautic/tires`](packages/tires/skills)                     | `add-tire-smoke-and-spray`                                                                          |
| [`@aeronautic/rotor`](packages/rotor/skills)                     | `add-rotor-effects`                                                                                 |
| [`@aeronautic/engine-sound`](packages/engine-sound/skills)       | `hear-the-engines`                                                                                  |
| [`@aeronautic/controls`](packages/controls/skills)               | `move-control-surfaces`                                                                             |
| [`@aeronautic/flight-model`](packages/flight-model/skills)       | `fly-an-aircraft`, `take-off-and-land`, `add-turbulence-and-fuel`, `fly-propellers-and-helicopters` |
| [`@aeronautic/hud`](packages/hud/skills)                         | `add-a-cockpit-hud`                                                                                 |

Coming from an earlier version? See
[Upgrading](https://romainlg29.github.io/aeronautic/docs/core/guides/upgrading/).

## The repository

- [`packages/afterburner`](packages/afterburner): `@aeronautic/afterburner`.
- [`packages/wing-vapor`](packages/wing-vapor): `@aeronautic/wing-vapor`.
- [`packages/contrails`](packages/contrails): `@aeronautic/contrails`.
- [`packages/lights`](packages/lights): `@aeronautic/lights`.
- [`packages/countermeasures`](packages/countermeasures): `@aeronautic/countermeasures`.
- [`packages/tires`](packages/tires): `@aeronautic/tires`.
- [`packages/rotor`](packages/rotor): `@aeronautic/rotor`.
- [`packages/engine-sound`](packages/engine-sound): `@aeronautic/engine-sound`.
- [`packages/gunfire`](packages/gunfire): `@aeronautic/gunfire`.
- [`packages/damage`](packages/damage): `@aeronautic/damage`.
- [`packages/controls`](packages/controls): `@aeronautic/controls`.
- [`packages/flight-model`](packages/flight-model): `@aeronautic/flight-model`.
- [`packages/hud`](packages/hud): `@aeronautic/hud`.
- [`packages/core`](packages/core): `@aeronautic/core`, which the others
  depend on.
- [`apps/docs`](apps/docs): a [Fumadocs](https://fumadocs.dev) site (Next.js,
  exported static) with a section per library: getting started, guides, live
  examples, the reference and how the shaders work. Deployed to GitHub Pages at
  <https://romainlg29.github.io/aeronautic/>.
- [`apps/playground`](apps/playground): the examples full window, and the
  scenes the picture checks draw.
- [`AGENTS.md`](AGENTS.md): the rules the code is held to.

## Development

```bash
pnpm install
pnpm dev             # the docs and live examples, on http://localhost:3000
pnpm dev:docs        # the same
pnpm dev:playground  # the examples full window, on http://localhost:5173
pnpm test            # vitest
pnpm lint            # oxlint
pnpm fmt             # oxfmt (fmt:check in CI)
pnpm typecheck
pnpm build           # the libraries, with tsdown (Rolldown)
pnpm build:docs      # the docs, into apps/docs/out
pnpm test:pictures   # draws each scene in a browser and compares it
```

There's no `pnpm docs` script, because that name is pnpm's own command (it
opens a package's homepage) and would win over the script.

The docs' Reference pages are written from the packages' doc comments by
`apps/docs/scripts/reference.ts`, before every docs build and dev server. Edit
the comments: the pages are not committed.

Each live example is a file in `apps/docs/examples/`. Its page runs that file
and shows it as the code, so the two cannot drift.

The fighter in the docs' "On a model" example is
`apps/docs/public/fighter.glb`. It is the Blender export with its meshes
compressed with meshopt and its textures capped at 2048² WebP (2.4 MB, from 6.8),
every node name kept: the plumes sit on its `FX_Exhaust_L` and `FX_Exhaust_R`
empties. The examples' `useModel` gives three's `GLTFLoader` its meshopt decoder.

The docs build reads `BASE_PATH` (default `/`) and `REPOSITORY_URL`, which the
Pages workflow sets.

## How it was made

These libraries were written with AI, under human supervision throughout. The AI
wrote much of the code. A human set the direction, reviewed every change,
checked each result in the browser and decided what shipped. The physics, the
look and the API were argued over and reworked until they were right, not
accepted as they first came out.

Performance was the main objective from the start:

- Every plume in a batch is one instanced draw.
- The raymarch runs inside a tight proxy hull, so pixels outside it are never
  shaded.
- Distance tiers cut the steps for plumes far from the camera.
- An optional half-resolution pass covers scenes with many nozzles.

Each of these was measured in GPU time, not FPS, from the worst-case viewpoint
(close up, astern) as well as the common one (abeam).
[Frame budget](https://romainlg29.github.io/aeronautic/docs/afterburner/how-it-works/frame-budget/)
in the docs shows where the time goes.

## Contributing

Bug reports, new presets, performance work and AI-assisted PRs are all
welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, the checks, how to
add a preset and how to measure performance. Report security issues privately,
as [SECURITY.md](SECURITY.md) describes.

The docs deploy on every push to `main`. Releases to npm are
the maintainer's, each package from a tag naming it, `core-v*`, `afterburner-v*`, `wing-vapor-v*`, `contrails-v*`, `lights-v*`, `countermeasures-v*`, `gunfire-v*`, `controls-v*`, `flight-model-v*`, `hud-v*`, `tires-v*`, `rotor-v*`, `engine-sound-v*` or `damage-v*` (see [RELEASING.md](RELEASING.md)).

What's planned next is in [ROADMAP.md](ROADMAP.md).

## License

[MIT](LICENSE) © Romain Le Gall
