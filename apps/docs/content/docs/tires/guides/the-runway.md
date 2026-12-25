---
title: The runway
description: "Where the ground is, how wet it is, and what a physics engine can say."
---

## Where it is

`ground` is a three.js `Plane` in world space, its normal up. By default it is
y = 0. It is read every frame, so for a runway that slopes, or one on a globe,
keep one plane and write to it:

```tsx
const ground = useMemo(() => new Plane(new Vector3(0, 1, 0), 0), []);

useFrame(() => {
  ground.setFromNormalAndCoplanarPoint(up, runwayPoint);
});

<Tires ground={ground}>
```

## From a physics engine

If your app knows when a wheel touches, say so, and the plane only gives which
way is up. A `<Tire>`'s ref is the tire as it is read every frame, so write to
it without a render:

```tsx
const left = useRef<TireSettings>(null);

useFrame(() => {
  if (!left.current) return;

  left.current.isOnGround = wheel.isInContact;
  left.current.loadNewtons = wheel.suspensionForce;
});

<Tire ref={left} target={nodes.Wheel_L} />;
```

`TireSettings` here is `Tire` from `@aeronautic/tires`.

## How wet it is

`waterDepthMeters` is the water standing over the runway's texture.

| Water          | What the tires do                                                 |
| -------------- | ----------------------------------------------------------------- |
| 0              | Smoke at touchdown                                                |
| 0.1 to 0.5 mm  | Less and less smoke, and a little spray                           |
| 0.5 to 2.5 mm  | No smoke, and spray as long as they roll                          |
| 2.5 mm or more | As above, and they hydroplane when fast enough for their pressure |

`useTires((tires) => tires.isHydroplaning)` says when one does.
`hydroplaningSpeed` in `@aeronautic/tires/physics` gives the speed, and the
flight stays yours: take the brakes off there.

## The wind

`windMetersPerSecond` carries the smoke and the mist, in world space. Across the
runway, it blows them off it.

## Moving the aircraft elsewhere

A jump is not taken for a landing, but the smoke stays where it was. Call
`clear()`, from the ref or `useTires`, when you start again.

## The light

`sunDirection`, `sunColor`, `sunIntensity`, `skyColor`, `skyIntensity` and
`exposure` are as for [contrails](/docs/contrails/start/introduction): give both
the same.

## How finely

`quality` is `"low"`, `"medium"`, `"high"` or `"ultra"`, or the fields: `puffs`,
the most in the air, and `spacingMeters`, how far apart a tire leaves them. Spray
is what takes puffs. With too few its trail behind the aircraft is shorter.
