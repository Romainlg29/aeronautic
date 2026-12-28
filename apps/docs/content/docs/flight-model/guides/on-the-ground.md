---
title: On the ground
description: "Wheels, brakes and your terrain: take off, land, and drive the tires' smoke."
---

An aircraft stands, rolls, takes off and lands once it has two things: wheels,
and a ground. Without `groundY` there is no ground, and it flies through
whatever you draw.

## Give it wheels

```ts
const aircraft = createAircraft(model, {
  massKilograms: 20_000,
  engines,
  wheels: [
    { at: model.getObjectByName("Tire_Left")! },
    { at: model.getObjectByName("Tire_Right")! },
    { at: model.getObjectByName("Tire_Nose")! },
  ],
});
```

`at` is the middle of the axle with the gear down, a node of the model or a
point in its frame. The radius comes from the node's size. A wheel ahead of the
centre of mass is steered by the pedals, and one behind it has a brake, unless
`steerRadians` and `hasBrake` say otherwise. For a bogie, give one wheel. An
aircraft has at most 8.

Each leg is as stiff as the weight on it asks for, so that the aircraft stands
with its wheels where the model has them. `travelMeters` is how far a leg gives,
0.3 by default.

The main wheels belong about a meter behind the centre of mass. Further back, the
elevator can't lift the nose. Ahead of it, the aircraft sits on its tail. If
yours won't take off, check `centreOfMass` first.

## Give it a ground

```tsx
<FlightModel
  aircraft={aircraft}
  groundY={(x, z) => terrain.heightAt(x, z)}
  initialPlacement={{ position: [0, 0, 0], isOnGround: true }}
  input={() => pilot}
/>
```

`groundY` is a height, 0 for a runway at y = 0, or a function of your terrain's
that gives the height at a point. It is called three times a frame for each
aircraft, on the page even when a worker does the flying, and the ground under an
aircraft is taken as the plane through those points.

`groundFriction` is how well tires hold: 0.7 dry, about 0.35 wet, 0.1 on ice.

## Take off and land

`brake` is a control beside the others, from 0 to 1. `isOnGround: true` puts the
aircraft on its wheels with its gear down, whatever the height of `position`.

- With its weight on the wheels, the stick back lifts the nose at a steady rate,
  and the gear doesn't come up.
- With the gear down, the fly-by-wire asks for 2 g at most, so that you can flare
  by hand.
- Close to the ground the wing lifts more and drags less, from about a wingspan
  down.

`model.read("wheelsOnGround")` says how many wheels carry something, and
`model.read("height")` how high the centre of mass is above the ground.

Only wheels touch. With the gear up, or upside down, the aircraft goes through the
ground: read the height, and end the flight there.

## Smoke from the wheels

`writeWheel` writes how a wheel stands to a
[`<Tire>`](../../../tires/start/introduction/)'s ref, so the smoke comes when that
wheel really touches, as hard as it is pressed:

```tsx
const tire = useRef<TireSettings>(null);

useFrame(() => {
  if (tire.current) model.current?.writeWheel(tire.current, 0);
});

<Tires>
  <Tire ref={tire} target={leftTire} />
</Tires>;
```

`TireSettings` here is `Tire` from `@aeronautic/tires`. It also writes `travelMeters`, how far up the leg is from where the model has it,
to move a leg that can slide. [Take off and land](../../examples/take-off-and-land/)
has all of it together.
