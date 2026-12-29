# @aeronautic/countermeasures

[![npm](https://img.shields.io/npm/v/@aeronautic/countermeasures/beta)](https://www.npmjs.com/package/@aeronautic/countermeasures)
[![CI](https://github.com/Romainlg29/aeronautic/actions/workflows/ci.yml/badge.svg)](https://github.com/Romainlg29/aeronautic/actions/workflows/ci.yml)
[![MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

<!-- An absolute URL: npm shows this README without the repo around it -->

![A delta fighter at night letting a program of flares go under its tail, each flame streaking back in the airstream and lighting the haze as it falls behind, rendered with @aeronautic/countermeasures](https://raw.githubusercontent.com/Romainlg29/aeronautic/main/.github/assets/countermeasures.gif)

Physically based **decoy flares and chaff** for [React Three Fiber](https://r3f.docs.pmnd.rs)
and three.js, written in TSL for three's `WebGPURenderer`.

- **The grain**: an MJU-7 class flare by default, 253 g of magnesium, Teflon
  and Viton, burning from every face at the composition's measured rate. It
  is gone when its thinnest side is, in about three seconds.
- **The flame**: what it radiates follows from what it burns, with the
  composition's measured efficiency. The flame's temperature, 2100 K, carries
  that to the eye: about 250,000 cd as it lights, fading as the grain
  shrinks.
- **The airstream**: the flame dims as it is swept off the grain, halved
  at 150 m/s, and what is swept off glows on as a flame behind it, some 9 m at
  release and shrinking as the flare slows. No measured curve is published
  openly: these numbers are estimates, and dials. Higher up it burns
  slower, as MTV's rate goes with the pressure, and is swept off less.
- **The smoke**: 1.13 kg of MgO, MgF₂ and carbon a kilogram burnt, laid
  along each flare's path in the puffs a missile's smoke is drawn in, spreading
  in the air's turbulence, and lit by the flames, the sun and the sky through
  its own shadow.
- **The flight**: thrown down at the cartridge's 30 m/s, then slowed by its
  own drag, a tumbling block's, from the aircraft's speed within a second,
  falling behind and below.
- **Chaff**: an RR-178 class cartridge, 88,775 m of aluminised glass
  fibre, 117 g. The airstream tears it into a cloud in a fifth of a second;
  it falls through the air at a fifth of a metre a second, as
  one-mil chaff is measured to, and spreading as the smoke does. Its
  fibres' shadow and aluminium light it, and each fibre, a mirror
  cylinder, glints: where the cloud thins it glitters. Falling, its
  fibres level out, and seen where the sun's reflection would be it flashes.
- **The wake**: the air this very aircraft leaves turning behind it carries
  the chaff and the smoke and drags the flares, from its mass, its span and
  how hard it pulls.
- **Programs**: bursts and salvos, the dispensers taking turns, of flares
  or chaff.
- **Glare** from the flame's real luminance and the exposure: the eye's own
  scatter (CIE 146), dimmed and reddened by the day's haze. The brightest
  flares light the scene.

None of it is drawn to a size or a timer by eye; the few estimates are
said to be.

**[Docs](https://romainlg29.github.io/aeronautic/docs/countermeasures/start/introduction/)** ·
**[Live example on the docs' fighter](https://romainlg29.github.io/aeronautic/docs/countermeasures/examples/at-night/)** ·
**[Under earthkit's atmosphere](https://romainlg29.github.io/aeronautic/docs/countermeasures/integrations/earthkit-atmosphere/)**

## Install

```bash
pnpm add @aeronautic/countermeasures@beta @aeronautic/core@beta three@~0.187
```

The same peer dependencies as the other packages: `@aeronautic/core`, `three`
0.187.x, plus `react` 19 and `@react-three/fiber` 9 (or 10) for
`@aeronautic/countermeasures/react`. It needs a `WebGPURenderer`, which falls
back to WebGL 2 by itself. In R3F, `gl={webgpuGl()}` from
`@aeronautic/core/react` makes one (`renderer={webgpuGl()}` on
React Three Fiber 10).

## Quick start

`<Countermeasures>` is a group where the aircraft's reference point sits. Put
it inside the model, with a component for each dispenser, and fire it:

```tsx
import {
  Countermeasures,
  CountermeasuresDispenser,
  type CountermeasuresHandle,
} from "@aeronautic/countermeasures/react";
import type { Ref } from "react";

// Positions in the model's frame, metres. Each throws down unless told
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

`flares.current?.fire()` lets the program go. A child of `<Countermeasures>`
has the same from the hook, `useCountermeasures((flares) => flares.fire)`, with
`release(dispenser, payload)`, `stop()` and `clear()`. The ref's `flares` lists
where each flare is, its velocity and whether it is lit, for a seeker to chase. Inside a
`<FlightProvider>` from `@aeronautic/core` the airspeed, the angles, the load
factor, the altitude and the air's density are the shared flight's.

The flames are in candela and the scene's light in cd/m²: `exposure` is
the number one cd/m² is drawn as, EV100 8 by default.

## The dials

Each is a physical quantity in SI units, and a prop of its own:

- **`flare`**: the grain's size, mass, density and burn rate, the energy it
  radiates per kilogram, the flame's temperature and emissivity, its drag
  and its ejection speed.
- **`chaff`**: the dipoles' total length, diameter, cut and density, their
  reflectance, the throw and the bloom.
- **The program**: `burst`, `burstIntervalSeconds`, `salvo`,
  `salvoIntervalSeconds`, `alternate`, `payload`: `"flare"` or `"chaff"`.
- **The aircraft**: `massKilograms` and `spanMeters`, which make its wake.
- **The flight**: `airspeedMetersPerSecond`, `angleOfAttackRadians`,
  `sideslipRadians`, `loadFactor`.
- **The air**: `altitudeMeters`, `visibilityMeters` and
  `turbulenceSquareMetersPerCubicSecond`.
- **The light**: `exposure`, the observer's age and eyes, and the sun and sky
  that light the smoke.

`<CountermeasuresDispenser>` takes a `<group>`'s props, a `target` node of the
model, and the `direction` it throws in.

## How it works

- **The grain.** A block a × b × c burning from every face at rate r is
  (a − 2rt) × (b − 2rt) × (c − 2rt) at t. MTV1 burns at 3.86 mm/s (Debnath
  et al., CEJEM 2025), so the MJU-7's 22.6 mm side is gone in 2.9 s.
- **The flame.** Its intensity in the 1.8–2.6 µm band is what it burns a
  second times MTV1's measured 179 J/(g sr). As a graybody at 2100 K, its
  luminance over its radiance in that band turns that into candela, and the
  band's intensity over its radiance is the flame's area.
- **The flight.** A tumbling block shows a quarter of its surface to the flow
  (Cauchy), with a cube's drag coefficient, 1.05 (Hoerner). At 250 m/s near
  sea level that is about 770 m/s²; once slowed it falls at 28 m/s. Flares
  are laid in the air, so a turning aircraft leaves them behind.
- **The smoke.** λ = ṁ Y / v a metre of path, spreading as σ² = σ₀² +
  ½ ε t³ (Richardson) and first by the flare's own wake, its depth
  κ λ / (√(2π) σ). Drawn as the eddies it is made of, up to 384 puffs a flare
  at `high`, lit by Henyey and Greenstein's phase, with its own shadow and the
  light it scatters again. Its optics are estimates.
- **Chaff.** Its fibres stop light with their shadow, π d L / 4, 1.77 m²,
  and reflect 0.91 of it, every way alike. It blooms to the size US patent
  4,653,403 gives, 1.75 × 11 m at 244 m/s, then falls with
  Lamb's drag on a cylinder in Oseen's flow. The fibres whose axis is
  square to the half way between the sun and the eye glint, a Poisson
  count of them a pixel. Falling, they level out within a few degrees, as
  the flow's torque and the eddies balance, and the share of mirror facing
  the half way sets the light: a flash at the sun's reflection. Its throw,
  its fibres' tumbling and their tilt are estimates.
- **The wake.** Two vortices π/4 of the span apart, Γ = n m g / (ρ V b₀), sink
  and break up as the contrails' do. What was let go turns round both, a cloud
  by the mean of the air over it: at 1 g the docs' fighter throws the air
  between them down at 3.7 m/s, at 7 g at 26.
- **Glare.** CIE 146's glare spread function times the illuminance at the
  eye, through the haze: the same as `@aeronautic/lights`, from
  `@aeronautic/core`.

### What it leaves out

- Altitude's effect on the flame's temperature: 2100 K everywhere.
- The flame's shape at the grain: a disc of its area.
- The smoke's shadow on the flares' own light.
- The wake's stretching and winding of a cloud, and the jets' push on it.
- Chaff's fibres' bending and flutter, and what it returns to a radar.

## Agent skills

The package ships `fire-flares-and-chaff` for coding agents, in `skills/`.
`npx @tanstack/intent@latest install` wires them in.

## License

[MIT](LICENSE) © Romain Le Gall
