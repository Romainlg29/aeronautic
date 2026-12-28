# @aeronautic/rotor

[![npm](https://img.shields.io/npm/v/@aeronautic/rotor/beta)](https://www.npmjs.com/package/@aeronautic/rotor)
[![CI](https://github.com/Romainlg29/aeronautic/actions/workflows/ci.yml/badge.svg)](https://github.com/Romainlg29/aeronautic/actions/workflows/ci.yml)
[![MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

Physically based **helicopter rotor effects** for
[React Three Fiber](https://r3f.docs.pmnd.rs) and three.js, written in TSL for
three's `WebGPURenderer`.

- **The blades**, as a camera's shutter sees them: exact at a standstill, in a
  streak and over many turns.
- **The tips' vortices**, winding down under the disc, white where the air is
  moist enough to condense in their cores.
- **Dust, sand, snow and sea spray**, lifted where the downwash runs out along
  the ground faster than it takes, stirred up, left behind, and drawn back down
  through the disc.
- **The air it moves**, at any point, for grass or a windsock.

All of it follows from the weight on the disc. The few estimates are said to be.

**[Docs](https://romainlg29.github.io/aeronautic/docs/rotor/start/introduction/)** ·
**[Live example](https://romainlg29.github.io/aeronautic/docs/rotor/examples/a-hover/)**

## Install

```bash
pnpm add @aeronautic/rotor@beta @aeronautic/core@beta three@~0.187
```

The same peer dependencies as the other packages: `@aeronautic/core`, `three`
0.187.x, plus `react` 19 and `@react-three/fiber` 9 (or 10) for
`@aeronautic/rotor/react`. It needs a `WebGPURenderer`, which falls back to
WebGL 2 by itself. In R3F, `gl={webgpuGl()}` from `@aeronautic/core/react` makes
one (`renderer={webgpuGl()}` on React Three Fiber 10).

## Quick start

`<Rotor>` is a group where the hub is. Put it inside the model, in place of the
model's own blades:

```tsx
import { Rotor } from "@aeronautic/rotor/react";

export const Helicopter = () => (
  <group position={[0, 6, 0]}>
    <HelicopterModel />
    <Rotor
      position={[0, 3.8, 0]}
      radiusMeters={8.18}
      blades={4}
      chordMeters={0.53}
      rotorSpeedRadiansPerSecond={27}
      massKilograms={8000}
      surface="dust"
      groundY={0}
    />
  </group>
);
```

Without children it draws everything. `<RotorBlades>`, `<RotorTipVortices>` and
`<RotorOutwash>` inside it draw only themselves. Inside a `<FlightProvider>` from
`@aeronautic/core` the airspeed, the angles, the load factor and the air are the
shared flight's.

## The dials

Each is a physical quantity in SI units, and a prop of its own:

- **The rotor**: `radiusMeters`, `blades`, `chordMeters`, `rootMeters`,
  `coningRadians`, `twistRadians`, `bladePitchRadians`, `clockwise`,
  `massKilograms`.
- **The flight**: `rotorSpeedRadiansPerSecond`, `thrustNewtons`,
  `airspeedMetersPerSecond`, `loadFactor` and the angles.
- **The air**: `altitudeMeters`, `temperatureOffsetKelvin`, `relativeHumidity`.
- **The ground**: `groundY`, `surface` (`dust`, `sand`, `snow`, `water`, `hard`
  or your own numbers) and `windMetersPerSecond`.
- **The light**: the sun, the sky, `shutterSeconds`, `bladeColor`.

### What it leaves out

- Two rotors' outwashes meeting, and any ground but a flat one.
- The blades' thickness, flapping and shadow.
- Dust past 14 seconds: it fades, where real dust drifts on.

## Agent skills

The package ships `add-rotor-effects` for coding agents, in `skills/`.
`npx @tanstack/intent@latest install` wires them in.

## License

[MIT](LICENSE) © Romain Le Gall
