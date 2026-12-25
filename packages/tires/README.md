# @aeronautic/tires

[![npm](https://img.shields.io/npm/v/@aeronautic/tires/beta)](https://www.npmjs.com/package/@aeronautic/tires)
[![CI](https://github.com/Romainlg29/aeronautic/actions/workflows/ci.yml/badge.svg)](https://github.com/Romainlg29/aeronautic/actions/workflows/ci.yml)
[![MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

Physically based **tire smoke and runway spray** for
[React Three Fiber](https://r3f.docs.pmnd.rs) and three.js, written in TSL for
three's `WebGPURenderer`.

- **Touchdown smoke**: a wheel comes down not turning, and the runway drags its
  tread until it keeps up. The rubber that costs goes up as smoke: its amount
  follows from the wheel's inertia and the landing speed.
- **Spray**: on a wet runway each tire throws the water in its way to both
  sides, as drops that fall back and mist that hangs behind.
- **Hydroplaning**: in deep water, above the speed its pressure sets, a tire
  rides on the water, its wheel slow to turn.

The few numbers that are estimates are
[said to be](https://romainlg29.github.io/aeronautic/docs/tires/how-it-works/the-smoke/).

**[Docs](https://romainlg29.github.io/aeronautic/docs/tires/start/introduction/)** ·
**[Live example](https://romainlg29.github.io/aeronautic/docs/tires/examples/landing/)**

## Install

```bash
pnpm add @aeronautic/tires@beta @aeronautic/core@beta three@~0.187
```

The same peer dependencies as the other packages: `@aeronautic/core`, `three`
0.187.x, plus `react` 19 and `@react-three/fiber` 9 (or 10) for
`@aeronautic/tires/react`. It needs a `WebGPURenderer`, which falls back to
WebGL 2 by itself.

## Quick start

Put `<Tires>` inside the aircraft, with a `<Tire>` at each wheel's axle, and move
the aircraft as you already do. A tire touches down when it reaches the
ground, `groundY`, 0 by default:

```tsx
import { Tire, Tires } from "@aeronautic/tires/react";

export const Jet = () => (
  <group>
    <JetModel />
    <Tires waterDepthMeters={0}>
      <Tire position={[-1.4, -1.8, 2.5]} radiusMeters={0.38} />
      <Tire position={[1.4, -1.8, 2.5]} radiusMeters={0.38} />
      <Tire position={[0, -1.9, -6]} radiusMeters={0.28} />
    </Tires>
  </group>
);
```

## The dials

Each is a physical quantity in SI units, and a prop of its own:

- **The runway**: `groundY`, or `ground`, a plane, for one that slopes,
  `waterDepthMeters`, `dryFriction` and `wetFriction`.
- **The air**: `altitudeMeters`, `windMetersPerSecond` and
  `turbulenceSquareMetersPerCubicSecond`.
- **The light**: `sunDirection`, `sunColor`, `sunIntensity`, `skyColor` and
  `skyIntensity`, as contrails'.
- **Each `<Tire>`**: `radiusMeters`, `widthMeters`, `pressurePascals`,
  `momentOfInertiaKilogramSquareMeters`, `loadNewtons`, and `isOnGround` for an app
  that knows its contacts.

`useTires` gives `touchdowns`, a sound's cue, `tiresOnGround`,
`isHydroplaning` and `clear()`.

`timeScale` slows or holds the tires alone, `<EffectClock>` from core every
effect.

## Agent skills

The package ships `add-tire-smoke-and-spray` for coding agents, in `skills/`.
`npx @tanstack/intent@latest install` wires them in.

## License

[MIT](LICENSE) © Romain Le Gall
