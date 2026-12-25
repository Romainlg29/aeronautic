---
title: Customising
description: "The size, shape, colour and place of every symbol, and of the glass."
---

The [example](../../examples/cockpit/) has four HUDs made of the same symbols.

## Change one, keep the rest

Put a symbol beside `<HudDefaults>` and it takes the place of the default of the
same kind:

```tsx
<Hud>
  <HudDefaults />
  <HudBoresight shape="waterline" />
  <HudBank visible={false} />
  <HudReadout name="mach" position={[0.125, -0.112]} />
</Hud>
```

The default readouts go by name: `loadFactor`, `peakLoadFactor`, `mach` and
`angleOfAttackReadout`. One with such a `name` starts from the default, so you
give only what changes.

## Every symbol

| prop                     | what it does                                      |
| ------------------------ | ------------------------------------------------- |
| `visible`                | shows it or not, or a function asked every frame  |
| `scale`                  | its size, 1 by default                            |
| `chromaticity`           | its colour, CIE x and y; the HUD's by default     |
| `brightness`             | its luminance over the HUD's, 1 by default        |
| `lineWidthScale`         | its line's width over the HUD's, 1 by default     |
| `characterHeightRadians` | its characters' height; the HUD's by default      |
| `name`                   | what it is called, to take the place of a default |

`scale` never moves a symbol off the world: a larger ladder still has its rungs
on their angles.

A function for `visible` makes a symbol wait, or flash:

```tsx
<HudText
  text="PULL UP"
  scale={2}
  chromaticity={[0.64, 0.33]}
  visible={({ flight }) =>
    flight.altitudeMeters < 150 && performance.now() % 500 < 300
  }
/>
```

## Each one's shape

Lengths are in radians on the glass.

| component                                     | its own props                                                                                                                                                             |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<HudBoresight>`                              | `shape` (`cross`, `waterline`), `sizeRadians`, `gapRadians`                                                                                                               |
| `<HudPitchLadder>`                            | `stepRadians`, `follows`, `gapRadians`, `endRadians`, `tipRadians`, `horizonRadians`, `dashes`, `labels`, `marginRadians`                                                 |
| `<HudFlightPathMarker>`                       | `radiusRadians`, `wingRadians`, `tailRadians`, `heldInField`                                                                                                              |
| `<HudAirspeed>`, `<HudAltitude>`, `<HudTape>` | `position`, `display` (`full`, `scale`, `box`), `side`, `heightRadians`, `span`, `tick`, `ticksPerNumber`, `rounding`, `decimals`, `label`, `boxCharacters`, `leastValue` |
| `<HudHeading>`                                | `position`, `reference` (`heading`, `track`), `display`, `side`, `widthRadians`, `spanRadians`, `tickRadians`, `ticksPerNumber`                                           |
| `<HudBank>`                                   | `position`, `side` (`bottom`, `top`), `radiusRadians`, `mostRadians`, `ticksRadians`                                                                                      |
| `<HudAngleOfAttack>`                          | `rangeRadians`, `onGear`, `side`, `besideRadians`, `lipRadians`                                                                                                           |
| `<HudReadout>`                                | `value`, `label`, `position`, `align`, `decimals`, `digits`, `characters`, `boxed`                                                                                        |
| `<HudText>`                                   | `text`, `position`, `align`, `boxed`                                                                                                                                      |

A tape's `span`, `tick` and `rounding` are in the unit it shows. Numbers that
suit feet do not suit metres, so give both if your `units` can change.

## The whole HUD

`<Hud>` sets the colour, brightness, line width and character height that the
symbols start from, and the [field and the glass](../the-glass/), which can be
round.

When none of this is enough, [draw your own](../your-own/).
