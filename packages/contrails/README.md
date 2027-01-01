# @aeronautic/contrails

[![npm](https://img.shields.io/npm/v/@aeronautic/contrails/beta)](https://www.npmjs.com/package/@aeronautic/contrails)
[![CI](https://github.com/Romainlg29/aeronautic/actions/workflows/ci.yml/badge.svg)](https://github.com/Romainlg29/aeronautic/actions/workflows/ci.yml)
[![MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

<!-- An absolute URL: npm shows this README without the repo around it -->

![A delta fighter cruising at the tropopause, a contrail forming behind each engine and merging into one, rendered with @aeronautic/contrails](https://raw.githubusercontent.com/Romainlg29/aeronautic/main/.github/assets/contrails.gif)

Physically based **contrails** for [React Three Fiber](https://r3f.docs.pmnd.rs)
and three.js, written in TSL for three's `WebGPURenderer`.

Each engine trails its own:

- **Forming** a fraction of a second behind the nozzle, where its exhaust has
  mixed with enough cold air to pass water saturation: the Schmidt–Appleman
  criterion, with the engines' efficiency.
- **Frozen** as it cools past -38 °C, and from then on held at saturation over
  ice by its crystals.
- **Carried down** with the wake: drawn round the vortex on its side, and sunk
  with the vortex pair until the stratification stops it.
- **Spreading** at the rate measured behind airliners at cruise, wider and
  thinner as it ages.
- **Thicker in reheat**, laid with all the fuel the lit burner burns: six
  times cruise's at full reheat, where less of its heat pushes.
- **Lasting** seconds in dry air, or for as long as it is drawn in air
  supersaturated over ice, where it grows.

None of it is drawn to a shape or a timer. Whether a trail forms is the
day's temperature against the threshold for its pressure and the engines;
how long it lasts is the day's humidity over ice; how wide and how dense it is
at each age follows from the fuel each metre was laid with. Turn, and the
trails curve behind the aircraft along the path it flew.

**[Docs](https://romainlg29.github.io/aeronautic/docs/contrails/start/introduction/)** ·
**[Live example on the docs' fighter](https://romainlg29.github.io/aeronautic/docs/contrails/examples/on-the-fighter/)**

The docs have guides, the live example, the full reference and how the
trails form. This README is the short version.

## Install

```bash
pnpm add @aeronautic/contrails@beta @aeronautic/core@beta three@~0.188
```

The same peer dependencies as the other packages: `@aeronautic/core`, `three`
0.188.x, plus `react` 19 and `@react-three/fiber` 9 (or 10) for
`@aeronautic/contrails/react`. It needs a `WebGPURenderer`, which falls back to
WebGL 2 by itself. It doesn't run on the classic `WebGLRenderer`. In R3F,
`gl={webgpuGl()}` from `@aeronautic/core/react` makes one (`renderer={webgpuGl()}` on
React Three Fiber 10).

## Quick start

`<Contrails>` is a group where the aircraft's reference point sits. Put it
inside the model, and give it the airframe, the flight and the day, with a component for each
engine:

```tsx
import { useLoader } from "@react-three/fiber";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { ContrailEngine, Contrails } from "@aeronautic/contrails/react";

export const Jet = () => {
  const { scene, nodes } = useLoader(GLTFLoader, "/jet.glb");

  return (
    <group>
      <primitive object={scene} />
      <Contrails
        massKilograms={20_000}
        spanMeters={14}
        airspeedMetersPerSecond={250}
        // The tropopause, 112 % over ice: the trails persist
        altitudeMeters={11_000}
        relativeHumidity={0.66}
      >
        {/* On a node of the model, or at a `position` in metres */}
        <ContrailEngine target={nodes.Exhaust_L} />
        <ContrailEngine target={nodes.Exhaust_R} />
      </Contrails>
    </group>
  );
};
```

A trail is kilometres long: give the camera a far plane to match, or draw
less with `lengthSeconds` (a minute by default). Drive the flight every frame through
the ref, or put the aircraft in a `<FlightProvider>` from `@aeronautic/core`.

`relativeHumidity` is over water, as core takes it. What decides whether a
trail lasts is the humidity over ice: `humidityOverWater` and `iceHumidity`
from `@aeronautic/contrails/physics` turn one into the other.

## The dials

Each is a physical quantity in SI units, and a prop of its own:

- **The airframe**: `massKilograms`, `spanMeters`, `liftToDrag` (or `drag`, from
  a `.flight` file by `capturedDrag` in `@aeronautic/flight-model`),
  `fuelPerThrust`, `maxThrustNewtons`, `dryThrustNewtons`. Dry, thrust is the
  drag, so the mass and the lift-to-drag set the fuel burnt; the consumption
  sets the engines' efficiency; the span sets the wake.
- **`fuel`**: `"kerosene"`, `"hydrogen"`, or `{ waterIndex, heatJoulesPerKilogram, iceIndex }`.
- **The flight**: `airspeedMetersPerSecond`, `angleOfAttackRadians`,
  `sideslipRadians`, `loadFactor`, `throttle`: 0 idle, 1 military power, 1.1
  full reheat.
- **The day**: `altitudeMeters`, `temperatureOffsetKelvin`, `relativeHumidity`.
- **The light**: the sun and the sky, and the crystals' anisotropy.

`useContrails((contrails) => contrails.persistent)` inside it, or
`ref.current.state`, says what the physics made of them: the threshold, the
humidity over ice, where the plume forms, the wake, and whether the trail
forms and persists.

## Missile smoke

`<MissileSmoke>` draws the trails of missiles' motors, in the same puffs. Put it
once, in what stands still, round every missile, with a `<MissileMotor>` at each
one's nozzle:

```tsx
import { MissileMotor, MissileSmoke } from "@aeronautic/contrails/react";

export const Missiles = ({ ids }: { ids: readonly string[] }) => (
  <MissileSmoke altitudeMeters={5_000}>
    {ids.map((id) => (
      <group key={id} name={id}>
        <MissileMotor position={[0, 0, 1.5]} propellant="aluminized" />
      </group>
    ))}
  </MissileSmoke>
);
```

A motor smokes from when it is mounted until it burns out, along the path its
missile flies. The missile can unmount when it hits: its smoke stays, widens and
fades. The propellant sets how much there is: `"aluminized"` leaves a dense white
trail, `"reducedSmoke"` a haze, `"minimumSmoke"` next to nothing, and all three a
contrail where the air is cold enough. See the
[guide](https://romainlg29.github.io/aeronautic/docs/contrails/guides/missile-smoke/).

## How it works

- **Forming.** The exhaust cools and dries along a straight mixing line. A
  contrail forms if it crosses water saturation: the Schmidt–Appleman
  criterion (Schumann, 1996), solved on Murphy and Koop's saturation curves.
  The trail starts at the dilution where the plume first saturates.
- **The engines.** Dry, the thrust is the drag, capped by what the engines
  make at military power, lapsing with altitude by Mattingly's law. Past the
  detent the burner lights as the afterburner's does, on a core at military
  power, and burns (1.6 + 0.27 M) / (0.9 + 0.30 M) times the fuel per newton
  (Mattingly, Heiser and Pratt, 2002). The efficiency is the thrust's power
  over the fuel's: a quarter dry, a sixth at full reheat.
- **The plume.** The mass of air a kilogram of fuel's exhaust has mixed with
  grows as 7000 t^0.8 (Schumann et al., 1998). From it come the plume's
  temperature, its width, and its ice, held at saturation over ice and shared
  among one crystal per soot particle. Their extinction is van de Hulst's.
- **The wake.** The lift's vortex pair, π/4 of the span apart, draws each
  trail round its core and sinks at Γ / (2π b₀), stopped by the buoyancy it
  gains in stable air.
- **Drawing it.** The path flown is kept by time, and each trail laid through
  it as Gaussian puffs left in the air, the plume's eddies, as many as make
  it wander round its mean by Dowling and Dimotakis' 0.23. Each pixel
  integrates a puff's optical depth along its ray in closed form, lit by the sun's single
  scattering, the light scattered many times and the sky, then fogged with the
  scene.

### What it leaves out

- The part of the exhaust left behind at flight level as the wake sinks, and
  the wake's break-up after a few minutes.
- Wind shear, which spreads an old persistent trail into a sheet.
- A trail laid in reheat is drawn with the plume's formation and efficiency
  of now, its fuel per metre of then: what the burner laid stays as thick,
  but forms where today's exhaust would. And the dilution is the one measured
  behind airliners at cruise, not a reheat jet's own.
- Contrails from the wing's own lift, the aerodynamic contrails: those are
  [`@aeronautic/wing-vapor`](https://www.npmjs.com/package/@aeronautic/wing-vapor)'s.
- A missile's hydrogen chloride, which draws droplets out of damp air too warm for
  a contrail, and its motor's light on its own smoke.
- The trails don't shadow the aircraft or each other.

## Agent skills

The package ships `add-contrails` and `add-missile-smoke` for coding agents, in `skills/`.
`npx @tanstack/intent@latest install` wires them in.

## License

[MIT](LICENSE) © Romain Le Gall
