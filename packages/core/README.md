# @aeronautic/core

The shared ground of the `@aeronautic` effects, for
[React Three Fiber](https://r3f.docs.pmnd.rs) and three.js:

- **One aircraft's flight** as a mutable store: airspeed, Mach, angle of
  attack, sideslip, load factor, rates, throttle, the pilot's controls,
  altitude and the air it flies through. It is written by hand from a flight
  model, or worked out by tracking an object as it moves. Every effect inside a
  `<FlightProvider>` reads it each frame without a React render.
- **The International Standard Atmosphere** and moist air: temperature,
  pressure, density, the speed of sound, ram pressure and the dew point.
- **A camera shake** worked out from the flight: gusts, the wing's buffet and
  the jolts you give it.
- **Six-view depth capture** of a model, for an effect that needs to know the
  airframe's shape.
- **A point of light as the eye sees it**: the haze's extinction, CIE 146's
  glare, the exposure and a blackbody's colour, shared by the lights and the
  flares.

Every other `@aeronautic` package depends on it, so it is installed with them.

## Install

```bash
pnpm add @aeronautic/core@beta
```

Its peer dependencies are `three` 0.187.x, plus `react` 19 and
`@react-three/fiber` 9 (or 10) for `@aeronautic/core/react`.

## One flight for every effect

Wrap an aircraft in a `<FlightProvider>`. Everything inside it follows the
same flight: the afterburner's throttle and air, the vapour's speed and angle
of attack, and the control surfaces.

```tsx
import { FlightProvider } from "@aeronautic/core/react";
import { Afterburner } from "@aeronautic/afterburner/react";
import {
  WingVapor,
  WingVaporCapture,
  WingVaporDefaults,
} from "@aeronautic/wing-vapor/react";
import { Airframe } from "@aeronautic/controls/react";

const Jet = ({ gltf }) => (
  <FlightProvider
    initialValues={{ airspeedMetersPerSecond: 200, altitudeMeters: 3000 }}
  >
    <primitive object={gltf.scene} />
    <Airframe object={gltf.scene} animations={gltf.animations} />
    {/* The model flies along -Z, and the exhaust streams aft along +Z */}
    <Afterburner position={[0, 0, 6]} />
    {/* Measured from the model, rather than a typed planform */}
    <WingVapor>
      <WingVaporCapture object={gltf.scene} />
      <WingVaporDefaults />
    </WingVapor>
  </FlightProvider>
);
```

The throttle runs from 0 at idle to 1 at military power, on to 1.1 at full
reheat. `reheatShare` says how much of the burner that lights, the same for
every effect: the afterburner draws the burner from it, and the contrails burn
its fuel.

Write to it from a flight model, as often as you like. A write costs a few
property assignments. The air is only worked out again when the altitude or the
day changes.

```tsx
const flight = useFlight();

useFrame(() => {
  flight.set({
    airspeedMetersPerSecond: model.speed,
    angleOfAttackRadians: model.alpha,
    loadFactor: model.g,
    throttle: input.throttle,
    pitch: input.stickY,
    roll: input.stickX,
  });
});
```

Or let it watch the aircraft: `track` works out the airspeed, the angles, the
load factor and the rates from how the object moves. The provider tracks it
before any other frame callback, so everything reads this frame's flight.

```tsx
<FlightProvider track={jetRef} seaLevelY={0} windMetersPerSecond={[5, 0, 0]}>
```

A provider that tracks has to sit inside the `<Canvas>`. Without `track`, it
can sit outside the Canvas and wrap a DOM HUD as well as the scene, because
React Three Fiber carries the context into the Canvas:

```tsx
<FlightProvider>
  <Hud />
  <Canvas>
    <Jet />
  </Canvas>
</FlightProvider>
```

### Conventions

- **Stick and pedals** run from −1 to 1. Right, aft (nose up) and right pedal
  are positive.
- **Throttle** is 0 at idle, 1 at military power and up to 1.1 at full reheat.
- **Flaps, airbrake and gear** run from 0 to 1, where 1 means fully down, out
  and down.
- **Sideslip** is positive with the air coming from the right.
- **Rates** are positive for right wing down, nose up and nose right.

### Reading it

| For                                    | Use                                                      | Renders                                        |
| -------------------------------------- | -------------------------------------------------------- | ---------------------------------------------- |
| An effect, a camera or a sound         | `useFlightFrame((values, dt) => …)`                      | never                                          |
| Your own class, read in its own update | `useFlight()`, then `flight.values` and `flight.version` | never                                          |
| A HUD or any other UI                  | `useFlight((v) => v.mach, { maximumHertz: 10 })`         | when the selection changes, at most that often |

`values` is a single object for the flight's whole life, written in place. Hold
on to it and read it inside a frame. `version` counts the writes, so a reader
can skip its work when nothing changed. Selections are
compared by value, so one that returns an object is fine; `equal` compares
them your own way.

An effect that runs on one engine reads its throttle from `useThrust()`, which
gives the nearest engine's `anchor` and `throttle`. `@aeronautic/controls`'
`<AirframeEngine>` provides it to whatever is inside it, which is how an
`<Afterburner>` inside an `<AirframeEngine>` sits on its exhaust and follows its
throttle. Outside an engine it is null.

`useFlight()` throws outside a provider, and says so.

Without React, use `new Flight(input)` together with `set`, `track`, `values`,
`version` and `subscribe`.

## Camera shake

`<CameraShake>` shakes the canvas's camera with the flight round it, and puts
it back before anything moves it again:

```tsx
<FlightProvider>
  <Jet />
  <CameraShake gustMetersPerSecond={1.5} />
</FlightProvider>
```

Gusts shake it by the airspeed, and the wing's buffet once the angle of attack
is past its onset. `useCameraShake((shake) => shake.jolt)` gives it a touchdown
or a blast, inside it. `strength={0}` turns it off, for those who ask for less
motion. Without React, `new CameraShake({ flight })` has `restore`, `update`,
`apply` and `jolt`.

## Pausing

`<EffectClock timeScale={0} />` holds every effect on the page, and any other
number plays them slower or faster. Without React it is
`effectClock.timeScale`.

## The atmosphere

```ts
import { moistAir, standardAtmosphere } from "@aeronautic/core";

standardAtmosphere(11_000); // { temperatureKelvin: 216.65, pressurePascals: 22632, pressure: 0.223 }
moistAir(3_000, 0.8, 10); // the density, the vapour and the dew point too, on a day 10 K warm
```

`speedOfSound`, `ramPressure`, `saturationPressure`, `mixingRatio` and
`dewPoint` are exported as well, with the constants they use.

## Depth capture

`captureViews(model, { forward, up })` gives a model's nearest and furthest
surfaces seen along each of its three axes, in the airframe's frame (x aft,
y up, z out along the left wing). The views are rasterised on the CPU, so no
renderer is needed and the result is the same everywhere. Each function has a
`…Steps` variant that yields every few thousand triangles. Pass it to
`runAsync` to spread a large model's capture over several frames.

`measureAirframe(views)` measures the wing and the body from them, and
`liftCoefficient` works out what that wing lifts slower than sound.
`@aeronautic/wing-vapor` draws its vapour from this wing and
`@aeronautic/flight-model` flies on it, so the two agree.

For a model known ahead of time, the repository's `shape-capture` command takes
the views on a GPU and writes what the effects measure from them to a 2.5 kB
file. `readCapture(await response.arrayBuffer())` reads it in place: see
[Captured shapes](https://romainlg29.github.io/aeronautic/docs/core/guides/captured-shapes/).

## Radar cross-section

`readRadarCrossSection(await response.arrayBuffer())` reads the `.rcs` file that
the repository's `radar-capture` command writes: how large an aircraft looks to
a radar, from any side, in each of its states and bands. A lookup allocates
nothing, and gives the same bits as the Rust reader on a server. See
[Radar cross-section](https://romainlg29.github.io/aeronautic/docs/core/guides/radar-cross-section/).

## Infrared signature

`readInfraredSignature(await response.arrayBuffer())` reads the `.infrared` file
that the repository's `infrared-capture` command writes: how brightly an
aircraft shines in the infrared, from any side, at the throttle, speed and
altitude it has now. It is in the same units as a decoy flare, for an app that
has a seeker choose between them. See
[Infrared signature](https://romainlg29.github.io/aeronautic/docs/core/guides/infrared-signature/).

## Volumes at half resolution

`createVolumePass(scene, camera)` draws the effects' raymarched volumes, the
afterburner's plumes and the wing's vapor, in a pass of their own at half the
frame's resolution, and composites them over the scene depth-aware, so an edge
in front of a flame stays sharp. In React, `<Volumes>` does it all:

```tsx
<Volumes
  initialOutputNode={({ output }) => output.add(bloom(output, 0.3, 0.2, 1))}
>
  <Jet />
</Volumes>
```

`initialOutputNode` is optional, and read once. With a render pipeline of your own, use the pass's
`output` as its output and put the pass in a `VolumePassContext`.

In a pipeline that draws the scene itself, a globe's say, `createVolumeLayer`
draws only the volumes, and its `composite` is a step to put among that
pipeline's own.

## Agent skills

The package ships `share-one-flight`, `shake-the-camera`, `draw-volumes`, `read-radar-cross-section`, `read-infrared-signature`, `upgrade-names` for coding agents, in `skills/`.
`npx @tanstack/intent@latest install` wires them in.

## License

MIT
