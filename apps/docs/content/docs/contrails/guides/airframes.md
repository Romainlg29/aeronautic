---
title: Airframes
description: "A fighter, an airliner, or yours: the numbers that set its trails, and the burner."
---

A few props say what the aircraft is, and everything about its trails that is
not the day follows from them:

- **`massKilograms`** and **`liftToDrag`** set the thrust: in level flight the
  engines push against the drag, the weight over the lift-to-drag ratio.
  Loaded to `n` g, the drag polar of a jet cruising for range,
  parasite drag three times the drag due to lift, makes it `(3 + n²) / 4` of
  that: a quarter less unloaded, the same pushed as pulled.
- **`fuelPerThrust`** turns that thrust into fuel burnt, and sets the
  engines' efficiency, how much of the fuel's heat pushes the aircraft.
- **`dryThrustNewtons`** caps it: each engine's sea-level static thrust dry, at
  military power, in newtons, lapsing with the air's pressure at altitude, to
  0.36 of it at 11 km and Mach 0.85. A 9 g pull asks for 21 times the level
  thrust; the default fighter's engines have about 2.3 dry.
- **`maxThrustNewtons`** is the same with full reheat, what the burner adds to it.
  For an engine with no reheat, give both the same.
- **`spanMeters`** spaces the wake's vortex pair, which carries the trails down.
- **`<ContrailEngine>`**s are where the trails start, one each.

## The defaults: a heavy fighter

Twin low-bypass engines close together at the tail, at 20 t and a lift-to-drag
of 9: about 1 g of fuel per metre per engine, a quarter of the fuel's heat
pushing it. The two trails merge into one within a second, drawn together by
the vortices on either side.

## The drag from a file

`liftToDrag` is one number, for cruise. If you have a
[`.flight` file](../../../flight-model/guides/captured-aircraft/) of your
aircraft, give the trails the drag in it:

```tsx
import { capturedDrag, readFlightData } from "@aeronautic/flight-model";

// Once, outside of any component
const drag = capturedDrag(readFlightData(flightFile));

<Contrails drag={drag} massKilograms={20_000} />;
```

The engines then push against the drag of that shape, at that speed and that
load, and `liftToDrag` is not read. In cruise the default fighter's trail is a
little thinner. In a turn it is thicker, and past the speed of sound much more so:

| the fighter's thrust at 10 km | `liftToDrag={9}` | from its file |
| ----------------------------- | ---------------- | ------------- |
| Mach 0.85, 1 g                | 21.8 kN          | 17.9 kN       |
| Mach 0.85, 2 g                | 38.1 kN          | 40.8 kN       |
| Mach 0.85, 3 g                | 59.1 kN          | 59.1 kN       |
| Mach 1.2, 1 g                 | 21.8 kN          | 78.5 kN       |

At 3 g both ask for more than the engines make dry up there, so
`dryThrustNewtons` sets the trail. The
[live example](../../examples/on-the-fighter/) switches between the two.

## An airliner

```tsx
<Contrails
  massKilograms={70_000}
  spanMeters={34}
  liftToDrag={17}
  // A high-bypass fan at cruise
  fuelPerThrust={16e-6}
  // A CFM56-7B's 27 300 lbf, in newtons, and no reheat
  maxThrustNewtons={121_400}
  dryThrustNewtons={121_400}
  airspeedMetersPerSecond={230}
>
  <ContrailEngine position={[-5.75, -1.5, 2]} />
  <ContrailEngine position={[5.75, -1.5, 2]} />
</Contrails>
```

A third of its fuel's heat pushes it, so its threshold is about a degree warmer
than the fighter's. The engines sit under the wing, far from the centreline,
so the trails stay two for longer before they wrap round the vortices, and
sink with the wake about a hundred metres.

| at 11 km, 112 % over ice | fighter  | airliner |
| ------------------------ | -------- | -------- |
| fuel per metre, each     | 0.99 g   | 1.41 g   |
| efficiency               | 25 %     | 33 %     |
| threshold                | -51.5 °C | -50.6 °C |
| forms behind             | 36 m     | 26 m     |
| width at 1 min, σ        | 9.0 m    | 10.7 m   |
| wake sinks, at most      | 89 m     | 107 m    |

## Reheat

`throttle` runs as a `Flight`'s does and the afterburner reads it: 0 at
idle, 1 at military power, on to 1.1 at full reheat. Dry, the engines hold the
flight, their thrust the drag, whatever the throttle. Past the detent the
burner lights as the afterburner's does, its first zone with a thump and the
rest staging in to the stop, on a core pushed to military power. Its thrust is
then what the burner makes, and its fuel what the burner burns, at reheat's
dearer consumption.

```tsx
<Contrails airspeedMetersPerSecond={250} throttle={1.1} />
```

Read from a shared `Flight`, the trail lights with the plume: the throttle
that lights the afterburner lays its fuel's water too.

| the fighter at 11 km, Mach 0.85 | dry, at cruise | full reheat |
| ------------------------------- | -------------- | ----------- |
| thrust, both engines            | 21.8 kN        | 84.1 kN     |
| fuel per metre, each            | 0.99 g         | 6.05 g      |
| efficiency                      | 25 %           | 16 %        |
| threshold                       | -51.5 °C       | -52.4 °C    |
| forms behind                    | 36 m           | 47 m        |
| width at 1 min, σ               | 9.0 m          | 22.1 m      |
| optical depth across, at 1 min  | 0.22           | 0.54        |

Six times the fuel lays six times the water and the soot to freeze it on, in
a plume that mixed with six times the air: two and a half times as wide and as
dense. Less of the heat pushes, so the threshold is a degree colder and the
plume takes longer to cool to it. What is laid while the burner is lit stays
as thick once it goes out, behind the aircraft where it was flown.

## Engines that move

A `<ContrailEngine>` is a group, so inside a part that moves it moves with it.
Its `target` sits it on a node of the model instead: a thrust-vectoring
nozzle, or a model whose engines are placed by its own animation.

```tsx
<Contrails>
  <ContrailEngine target={nodes.Nozzle_L} />
  <ContrailEngine target={nodes.Nozzle_R} />
</Contrails>
```

Left without children, `<Contrails>` has the default fighter's two engines.

## What it burns

```tsx
<Contrails fuel="hydrogen" />
```

Hydrogen makes seven times the water for each kilogram, and nearly three times
the heat: its mixing line is twice as steep, so it trails in air seven degrees
warmer than kerosene does. With no soot it seeds a hundred times fewer
crystals, which grow ten times larger from the same air: a trail that dims the
light half as much. Give `{ waterIndex, heatJoulesPerKilogram, iceIndex }` for any other
fuel.
