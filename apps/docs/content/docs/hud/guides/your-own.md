---
title: Symbols of your own
description: "A number, or anything a pen can write."
---

## A number

```tsx
<Hud>
  <HudDefaults />
  <HudReadout
    label="THR"
    value={({ flight }) => flight.throttle * 100}
    position={[0.125, -0.112]}
  />
</Hud>
```

`position` is right of the middle of the field and above it, in radians. The
field is ±0.22 wide and about ±0.19 high.

## A scale or a text

```tsx
<HudTape
  label="THR"
  value={({ flight }) => flight.throttle * 100}
  position={[0.05, -0.05]}
  heightRadians={0.08}
  leastValue={0}
/>
<HudText text="GEAR" boxed visible={({ flight }) => flight.gear > 0.5} />
```

`text` can be a function too. Have it choose among texts rather than make one.

## Anything else

`<HudSymbol>` gives you the pen every frame. The pen works in radians from the
boresight, x to the right and y up. `situation.project` says where a point of
the world is seen:

```tsx
const at = new Vector2();

const drawRunway = (pen, situation) => {
  if (situation.project(RUNWAY, at)) pen.circle(at.x, at.y, 0.012);
};

<Hud>
  <HudDefaults />
  <HudSymbol draw={drawRunway} />
</Hud>;
```

- `line`, `circle`, `box`, `text` and `number` write. Texts are capitals, digits and
  `- + . : /`.
- `place(x, y, angle)` moves and turns what follows, until the symbol ends.
- `brightness`, `lineWidthScale` and `characterHeight` change what follows, until
  the symbol ends. Its colour is its `chromaticity`; for two colours, use two
  symbols.
- `situation` has the pitch, bank, heading and climb, the field's edges, the
  settings and the `flight`.

`draw` runs every frame, so make no object or string in it. `number` writes a
number without a string.

Next, [the glass](../the-glass/).
