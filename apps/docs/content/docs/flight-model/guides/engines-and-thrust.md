---
title: Engines and thrust
description: "Thrust from the plume's own settings, a rating to meet, the mixture, and vectoring."
---

An engine is the afterburner's params, resolved, and where its exhaust leaves:

```tsx
const settings = resolve_afterburner_params({ nozzleRadiusM: 0.4 });

const engines = [{ settings, at: nodes.Exhaust }];
```

Give `<Afterburner>` the same params and the plume and the push are one engine.
A bigger nozzle, a higher exit pressure or a faster exhaust all push harder.

## Meeting a rating

The presets' numbers are open-literature estimates. If you know the engine's
rated thrust, standing at sea level, give it: the engine is scaled to meet it,
and still follows its settings, its altitude and its speed.

```tsx
{ settings, at: nodes.Exhaust, maxThrustN: 129_000, dryThrustN: 76_000 }
```

## The mixture

A rocket's `propellant` moves its exhaust's temperature. Its pumps still move
the same mass, so a mixture off its best is a cooler chamber, less thrust, and
less from each kilogram. Say what temperature it was built to run at, so the
model knows which way it has moved:

```tsx
const built = resolve_afterburner_params(undefined, "rocket_methalox");
const rich = resolve_afterburner_params(
  { propellant: { fuel: "methane", mixtureRatio: 2.8 } },
  "rocket_methalox",
);

const engine = {
  settings: { ...rich, designTemperatureK: built.exitTemperatureK },
  at: [0, 0, 8],
};
```

A jet has no mixture to set: its throttle is one. Its reheat's
`exitTemperatureK` works the same way.

## Thrust vectoring

```tsx
{ settings, at: nodes.Exhaust, vectoring: { pitchRad: 0.26, yawRad: 0.26 } }
```

The nozzles move with the elevators and the rudders, in proportion, as
[`<ControlSurfaces>`](../../../controls/guides/engines/) draws them. Both axes
share one round limit. Slow, they do most of the turning: the surfaces have no
air to work with, and the thrust doesn't care.
