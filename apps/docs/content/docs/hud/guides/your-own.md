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

- `line`, `circle`, `text` and `number` write. Texts are capitals, digits and
  `- + . : /`.
- `place(x, y, angle)` moves and turns what follows, until the symbol ends.
- `situation` has the pitch, bank, heading and climb, the field's edges, the
  settings and the `flight`.

`draw` runs every frame, so make no object or string in it. `number` writes a
number without a string.

Next, [the glass](../the-glass/).
