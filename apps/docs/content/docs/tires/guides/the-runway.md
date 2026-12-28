---
title: The runway
description: "Where the ground is, how wet it is, and what a physics engine can say."
---

## Where it is

`groundY` is how high it is, in world space, and 0 by default. For a runway that
slopes, or one on a globe, give `ground` instead: a three.js `Plane`, its normal
up. It is read every frame, so keep one and write to it:

```tsx
const ground = useMemo(() => new Plane(new Vector3(0, 1, 0), 0), []);

useFrame(() => {
  ground.setFromNormalAndCoplanarPoint(up, runwayPoint);
});

<Tires ground={ground}>
```

## From a physics engine

If your app knows when a wheel touches, say so, and the ground only gives which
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

## With stepped physics

How fast a tire goes is read from where it was over the last fifth of a second,
so an aircraft moved by physics that steps apart from the frames smokes as much
as one moved every frame. A wheel that has kept up with the runway does not
smoke again until it has left it: holding the aircraft still, or braking,
makes no second burst.

To hold the smoke and the spray with your game, use
[`<EffectClock>`](../../../core/guides/pausing/).

`@aeronautic/flight-model` has [wheels of its own](../../../flight-model/guides/on-the-ground/),
and writes to each `<Tire>` whether it touches and what it carries.

## Moving the aircraft elsewhere

A jump is not taken for a landing, but the smoke stays where it was. Call
`clear()`, from the ref or `useTires`, when you start again.

## The light

`sunDirection`, `sunColor`, `sunIntensity`, `skyColor` and `skyIntensity` are as
for [contrails](/docs/contrails/start/introduction): give both
the same.

## How finely

`quality` is `"low"`, `"medium"`, `"high"` or `"ultra"`, or the fields: `puffs`,
the most in the air, and `spacingMeters`, how far apart a tire leaves them. Spray
is what takes puffs. With too few its trail behind the aircraft is shorter.
