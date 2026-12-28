# @aeronautic/gunfire

[![CI](https://github.com/Romainlg29/aeronautic/actions/workflows/ci.yml/badge.svg)](https://github.com/Romainlg29/aeronautic/actions/workflows/ci.yml)
[![MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

An aircraft's **gun fire** for [React Three Fiber](https://r3f.docs.pmnd.rs)
and three.js, written in TSL for three's `WebGPURenderer`: the **muzzle flash**,
the **tracers**, the **smoke** and the **impacts**.

- **The flash** lights the airframe and flickers as the rate beats against the
  frames. No two are alike.
- **The tracers** are streaked over the time the shutter is open, slow down,
  fall, and burn out.
- **The smoke** stays in the air where the gun fired and spreads as the aircraft
  flies on, lit by the sun and the sky.
- **The impacts** are sparks from metal, dust from soil and splashes from water,
  where your app says a round hit.
- **Glare** round each light is the eye's own scatter (CIE 146), dimmed and
  reddened by the day's haze.

> **The defaults are visual estimates.** Unlike the other `@aeronautic` packages,
> the brightnesses, sizes, speeds and times here are chosen by eye, not taken
> from measurements of a real gun. Each is a setting.

**[Docs](https://romainlg29.github.io/aeronautic/docs/gunfire/start/introduction/)** ·
**[Live example on the docs' fighter](https://romainlg29.github.io/aeronautic/docs/gunfire/examples/a-burst/)**

## Install

```bash
pnpm add @aeronautic/gunfire@beta @aeronautic/core@beta three@~0.187
```

`react` 19 and `@react-three/fiber` 9 (or 10) are needed for
`@aeronautic/gunfire/react`. It needs a `WebGPURenderer`, which falls back to
WebGL 2 by itself: in R3F, `gl={webgpuGl()}` from `@aeronautic/core/react`
makes one (`renderer={webgpuGl()}` on React Three Fiber 10).

## Quick start

Put `<Gunfire>` at the aircraft's reference point, with a muzzle for each gun:

```tsx
import {
  Gunfire,
  GunfireMuzzle,
  type GunfireHandle,
} from "@aeronautic/gunfire/react";
import type { Ref } from "react";

// Positions in the model's frame, metres. Each fires where the aircraft points
export const Jet = ({ gun }: { gun: Ref<GunfireHandle> }) => (
  <group>
    <JetModel />
    <Gunfire ref={gun} airspeedMetersPerSecond={250}>
      <GunfireMuzzle position={[1.45, 0.4, -3.2]} />
    </Gunfire>
  </group>
);
```

`gun.current?.start()` holds the trigger and `stop()` lets it go; `burst(50)`
fires fifty rounds from each muzzle, and `clear()` empties the air. A child of
`<Gunfire>` has the same from the hook, `useGunfire((gun) => gun.start)`. Inside
a `<FlightProvider>` from `@aeronautic/core`, the airspeed, the angles and the
altitude are the shared flight's.

`<GunfireMuzzle target={node}>` sits on a node of the model, and `direction`
aims it in its own frame.

## Bullet impacts

Put a `<BulletImpacts>` in the scene. Your app finds the hits, and `stopTracer`
is where to look for them: it is given each tracer's way through the frame, and
ends the tracer when it returns `true`.

```tsx
import {
  BulletImpacts,
  Gunfire,
  type BulletImpactsHandle,
} from "@aeronautic/gunfire/react";
import { useCallback, useRef } from "react";
import { Vector3 } from "three";

const point = new Vector3();

/** A gun over flat ground, at a height of 0. */
export const Strafing = () => {
  const impacts = useRef<BulletImpactsHandle>(null);

  const stopTracer = useCallback((from: Vector3, to: Vector3) => {
    if (from.y < 0 || to.y >= 0) return false;

    point.lerpVectors(from, to, from.y / (from.y - to.y));
    impacts.current?.hit({ surface: "soil", position: point.toArray() });

    return true;
  }, []);

  return (
    <>
      <group position={[0, 300, 0]} rotation-x={-0.3}>
        <Gunfire stopTracer={stopTracer} />
      </group>
      <BulletImpacts ref={impacts} />
    </>
  );
};
```

A hit is on `"metal"`, `"soil"` or `"water"`, and can say which way the surface
faces, which way the round flew, and what moving `object` it hit.
[The guide](https://romainlg29.github.io/aeronautic/docs/gunfire/guides/bullet-impacts/)
has every field and setting.

## The settings

Each is a prop of its own:

- **The rate**: `roundsPerMinute`, and `tracerEvery` so many rounds.
- **The tracers**: `tracerSpeedMetersPerSecond`, `tracerHalfSpeedSeconds`,
  `tracerSeconds`, `tracerCandelas`, `tracerColor`, `tracerRadiusMeters`,
  `dispersionRadians` and `shutterSeconds`.
- **The flash**: `flashSeconds`, `flashCandelas`, `flashTemperatureKelvin`,
  `flashLengthMeters` and `flashRadiusMeters`.
- **The smoke**: `smokeSquareMetersPerSecond`, `smokeRadiusMeters` and
  `smokeAlbedo`.
- **The air**: `airspeedMetersPerSecond`, `angleOfAttackRadians`,
  `sideslipRadians`, `altitudeMeters`, `visibilityMeters` and
  `turbulenceSquareMetersPerCubicSecond`.
- **The light**: `exposure`, the scene's value for 1 cd/m² (EV100 8 by default),
  `ageYears` and `pigmentation`, and the sun and sky on the smoke. With no
  `sunIntensity` or `skyIntensity`, as by default, the smoke is dark.

## What it leaves out

- Finding what the rounds hit: that is your app's ray cast.
- Rounds that are not tracers: they are counted, not flown, so `stopTracer` does
  not see them.
- Marks: an impact leaves no hole or scorch on what it hit.
- The air's flow round the airframe: the smoke goes straight back from the
  muzzle, through whatever is behind it.
- The flash's light on the smoke, and the smoke's own shadow.

## Agent skills

The package ships `fire-a-gun` for coding agents, in `skills/`.
`npx @tanstack/intent@latest install` wires them in.

## License

[MIT](LICENSE) © Romain Le Gall
