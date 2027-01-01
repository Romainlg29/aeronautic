---
title: Flying it
description: "Drive the flight every frame from a flight model: load factor, roll and sideslip."
---

The vapor comes and goes with the flight. Lift, and with it every vortex and
every suction peak, follows from the airspeed and the angle of attack, so those
are the two dials a scene writes every frame.

## From a shared flight

Inside a [`<FlightProvider>`](../../../core/guides/one-flight/), the vapor
reads the flight's airspeed, angle of attack, sideslip, altitude, day and
humidity on its own, whenever the flight changes, without a React render. The
plumes and the control surfaces read the same flight:

```tsx
const flight = useFlight();

useFrame(() => {
  flight.set({
    airspeedMetersPerSecond: aircraft.airspeed,
    angleOfAttackRadians: aircraft.alpha,
    altitudeMeters: aircraft.position.y,
  });
});

<WingVapor spanMeters={14} />;
```

The flight wins over the props for what it holds. The altitude is
read to the nearest 10 m, so a climb rewrites the condensation table every
10 m rather than every frame. `flight` picks another flight, and
`flight={null}` flies only the props.

## Without a provider

Outside a provider, make a `Flight` and give it as `flight`. It is a store, not
React state: writing it renders nothing.

```tsx
const flight = useInstance(() => new Flight({ relativeHumidity: 0.9 }), []);

useFrame(() => {
  flight.set({
    airspeedMetersPerSecond: aircraft.airspeed,
    angleOfAttackRadians: aircraft.alpha,
  });
});

<WingVapor flight={flight} />;
```

The physics is only worked out again when a value changed, so it is cheap to
write every frame. A new altitude or humidity rewrites the condensation table,
a few hundred moist adiabats: fine every frame, but not free.

`<WingVapor>`'s ref is the `WingVaporHandle`, the `WingVapor` class underneath,
and so is `useWingVapor()` in a child. Its `setSettings` replaces every setting,
as the props do, so a prop that changes wins again.

## From the load factor

A flight model usually knows the g, not the angle of attack.
`angleOfAttackForLoad` inverts the lift curve for it:

```ts
import { moistAir } from "@aeronautic/core";
import { angleOfAttackForLoad } from "@aeronautic/wing-vapor/physics";

const air = moistAir(altitudeMeters, relativeHumidity, temperatureOffsetKelvin);
const airspeedMetersPerSecond = mach * air.soundMetersPerSecond;

const alpha = angleOfAttackForLoad(
  vapor.airframe, // its mass included
  g,
  airspeedMetersPerSecond,
  air,
);

flight.set({
  airspeedMetersPerSecond: airspeedMetersPerSecond,
  angleOfAttackRadians: alpha,
});
```

Past the most the wing can lift, it returns the angle of that maximum: the wing
is stalled, and pulls no harder.

If the camera follows the flight path, pitch the model up by that angle: the
nose sits above the path by the angle of attack.

## Rolls and sideslips

A roll loads the wing going down harder than the one coming up, and a sideslip
loads one wing of a swept aircraft more than the other. Each tip's vortex, each
leading-edge vortex and each half of the sheet takes its own side's share, so
the downgoing wing in a rolling pull fogs first and trails longest.

- **`rollRateRadiansPerSecond`**: left out, the vapor measures it from how the group it
  follows turns, frame by frame. Give it when your flight model knows it.
- **`sideslipRadians`**: positive blows from the right, as a `Flight`'s does.
  None by default.
- **`pitch`, `roll`, `flaps`**: where the elevons and the flaps are, as a
  `Flight` has them. They move the vapor only with the lift of a
  [captured aircraft](../any-shape/), which knows what they do.

## The trails follow the flight

A vortex stays in the air it was shed into while the aircraft flies on, so a
trail is the tip's own path through the air: a curve in a turn, a corkscrew in
a roll. The vapor records the attitude of what it follows every frame and
integrates the airspeed along it. You don't have to move the aircraft through
the world for the trails to stream: a model held still in a showcase trails the
same as one flown through a game's world.

## Reading what it worked out

In a child of `<WingVapor>`, `useWingVapor` selects from it and renders when
that changes:

```tsx
const load = useWingVapor((vapor) => vapor.flight.loadFactor.toFixed(1));
```

`vapor.state` is everything the vapor is drawn from:

```ts
const { air, flight, visible } = vapor.state;

air.dewPointKelvin; // and the density, the pressure, the speed of sound…
flight.mach;
flight.loadFactor;
flight.liftCoefficient;
flight.breakdown; // how much of the leading-edge vortex is whole, 1 to 0
visible; // whether anything can fog at all
```
