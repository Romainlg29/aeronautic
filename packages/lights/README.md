# @aeronautic/lights

[![npm](https://img.shields.io/npm/v/@aeronautic/lights/beta)](https://www.npmjs.com/package/@aeronautic/lights)
[![CI](https://github.com/Romainlg29/aeronautic/actions/workflows/ci.yml/badge.svg)](https://github.com/Romainlg29/aeronautic/actions/workflows/ci.yml)
[![MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

<!-- An absolute URL: npm shows this README without the repo around it -->

![A delta fighter on the apron at night, its strobes flashing and its red beacon lit, the navigation lights handing over to the white tail light as the camera goes round, rendered with @aeronautic/lights](https://raw.githubusercontent.com/Romainlg29/aeronautic/main/.github/assets/lights.gif)

Physically based **aircraft lights** for [React Three Fiber](https://r3f.docs.pmnd.rs)
and three.js, written in TSL for three's `WebGPURenderer`.

- **Navigation lights**: red to the left, green to the right, white astern,
  over the arcs and with the intensities of the airworthiness rules
  (CS/FAR 25.1385–1397). Seen from outside its arc, a light falls to the
  spill the rule allows.
- **Anti-collision lights**: flashing 40 to 100 times a minute (25.1401). Each
  flash is seen at its **Blondel–Rey** effective intensity, not its peak.
- **Landing and taxi lights**: their beams as photometric cones that light the
  ground, and show in the air through what it scatters.
- **Glare** from the light's real luminance and the exposure: the eye's own
  scatter round a point of light (CIE 146), not a bloom tuned by eye.
- **The air**: haze and molecules dim each light, the blue more than the red,
  with the day's visibility.

None of it is drawn to a size or a timer. How bright a light looks is its
intensity towards the camera, over the distance squared, less what the air
takes, at the scene's exposure.

**[Docs](https://romainlg29.github.io/aeronautic/docs/lights/start/introduction/)** ·
**[Live example on the docs' fighter](https://romainlg29.github.io/aeronautic/docs/lights/examples/at-night/)**

The docs have guides, the live example, the full reference and how the
lights are worked out. This README is the short version.

## Install

```bash
pnpm add @aeronautic/lights@beta @aeronautic/core@beta three@~0.188
```

The same peer dependencies as the other packages: `@aeronautic/core`, `three`
0.188.x, plus `react` 19 and `@react-three/fiber` 9 (or 10) for
`@aeronautic/lights/react`. It needs a `WebGPURenderer`, which falls back to
WebGL 2 by itself. It doesn't run on the classic `WebGLRenderer`. In R3F,
`gl={webgpuGl()}` from `@aeronautic/core/react` makes one (`renderer={webgpuGl()}` on
React Three Fiber 10).

## Quick start

`<Lights>` is a group where the aircraft's reference point sits. Put it
inside the model, with a component for each light:

```tsx
import { useLoader } from "@react-three/fiber";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {
  AntiCollisionLight,
  LandingLight,
  Lights,
  NavigationLight,
} from "@aeronautic/lights/react";

export const Jet = () => {
  const { scene, nodes } = useLoader(GLTFLoader, "/jet.glb");

  // Each on a node of the model, or at a `position` in metres. A lamp points
  // along its node's -Z
  return (
    <group>
      <primitive object={scene} />
      <Lights visibilityMeters={4000}>
        <NavigationLight side="left" target={nodes.Nav_L} />
        <NavigationLight side="right" target={nodes.Nav_R} />
        <NavigationLight side="aft" target={nodes.Nav_Tail} />
        <AntiCollisionLight color="white" target={nodes.Strobe_Top} />
        <AntiCollisionLight phaseSeconds={0.5} target={nodes.Beacon_Bottom} />
        <LandingLight onGear target={nodes.Landing} />
      </Lights>
    </group>
  );
};
```

`onGear` holds a lamp off until the gear is down: give `gear`, 0 up to 1
down, or let a `<FlightProvider>` from `@aeronautic/core` give it.

The lights are in candela and the scene's light in cd/m²: `exposure` is
the number one cd/m² is drawn as. By default it is EV100 3, a floodlit apron
at night; `exposureEv100` from `@aeronautic/lights/physics` gives it for
another.

## The dials

Each is a physical quantity in SI units, and a prop of its own. `<Lights>`
takes what every light shares:

- **`altitudeMeters`** and **`visibilityMeters`**: the air.
- **`exposure`**, **`ageYears`**, **`pigmentation`** and **`perception`**: the
  scene's exposure, the observer's eyes, and whether a flash is seen by an eye
  or a camera.
- **`gear`**: 0 up to 1 down.

Each light takes its own, and `on`, `illuminates` and `chromaticity`:

- **`<NavigationLight>`**: its `side`, how many times the rule's minimum it
  gives (`intensityScale`), and its `spill` past its arc.
- **`<AntiCollisionLight>`**: its `color`, `phaseSeconds`,
  `effectiveCandelas`, `flashesPerMinute` and the flash's `pulse`.
- **`<LandingLight>`**: its `lamp`, `direction`, and whether it waits for the
  gear (`onGear`).

`useLights()` inside gives the `Lights` class, and
`useLights((lights) => lights.lit)` how many are lit.

## How it works

- **The rule.** Each navigation light's intensity is the minimum CS/FAR 25
  sets for the direction it is seen from, in the aircraft's axes, times
  `intensityScale`. Past its arc it falls to the overlap the rule allows. The colours
  are inside the rule's chromaticity boxes.
- **Flashes.** A flash's effective intensity is Blondel and Rey's
  ∫ I dt / (0.2 + t₂ − t₁), over the window that makes it largest. 400 cd
  effective from a xenon tube dying away in 0.2 ms takes a peak of about
  403 000 cd.
- **The air.** Molecules scatter as Rayleigh found, as λ⁻⁴, and a
  continental haze as λ^-1.3, Ångström's exponent. Koschmieder's 3.912 over
  the visibility gives the extinction at 550 nm, the haze's share being what
  the molecules leave.
- **Glare.** CIE 146's glare spread function, for the observer's age and
  eyes, times the illuminance at the eye. It is drawn out to where it falls
  below what the screen shows.
- **Beams.** A lamp's beam is a Gaussian falling to a tenth of the peak at
  half the catalogue's spread. It lights the scene as a spot light, and the
  air is summed along each ray through its cone, with Henyey–Greenstein
  scattering.

### What it leaves out

- The haze between a lamp and the ground it lights: under a per cent at a
  taxi light's distances.
- A lens's flare: the glare is the eye's, with no spikes or ghosts.
- The intensity towards the camera is worked out once a frame, from where the
  camera was when the frame began.
- A page's own bloom, if it has one, adds to the glare.

## Agent skills

The package ships `light-an-aircraft` for coding agents, in `skills/`.
`npx @tanstack/intent@latest install` wires them in.

## License

[MIT](LICENSE) © Romain Le Gall
