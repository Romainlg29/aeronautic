---
title: Symbols
description: "Which ones there are, and how to leave some out."
---

With no children, `<Hud>` shows `<HudDefaults>`: every symbol below down to
`<HudReadout>`. Any child replaces them. To keep them and change a few, see
[customising](../customising/).

```tsx
<Hud>
  <HudPitchLadder />
  <HudFlightPathMarker />
  <HudAirspeed />
  <HudAltitude />
</Hud>
```

| component               | what it shows                                                  |
| ----------------------- | -------------------------------------------------------------- |
| `<HudBoresight>`        | the mark where the nose points                                 |
| `<HudPitchLadder>`      | the horizon and the angles above (solid) and below it (dashed) |
| `<HudFlightPathMarker>` | where the aircraft is going                                    |
| `<HudAirspeed>`         | the airspeed's scale, on the left                              |
| `<HudAltitude>`         | the altitude's, on the right                                   |
| `<HudHeading>`          | the heading's, along the top                                   |
| `<HudBank>`             | the bank's arc, its pointer towards the ground, to 45°         |
| `<HudAngleOfAttack>`    | the approach bracket, with the gear down                       |
| `<HudReadout>`          | a number                                                       |
| `<HudTape>`             | a scale of your own                                            |
| `<HudText>`             | a text                                                         |
| `<HudSymbol>`           | anything you draw                                              |

## Units

`units` is `knots-feet` or `metric`, km/h and metres. `airspeedReference` is
`calibrated`, what a pilot flies by, or `true`. They differ a lot
[at altitude](../../how-it-works/the-numbers/).

## The flight path marker

In a steep pull the aircraft goes well below where it points, and the marker can
leave the field of view. It is then held at the edge and crossed out: it no
longer says where the aircraft goes.

## The approach bracket

With the marker level with the bracket's middle, the angle of attack is right.
Above it the aircraft is fast, below it slow. The bracket spans 11° to 15° by
default, an F-16's; give your aircraft's as `rangeRadians`.

## The most it has pulled

The second `G` keeps the highest load factor. `useHud` reads it and resets it:

```tsx
const ResetPeak = () => {
  const peak = useHud((hud) => hud.peakLoadFactor);
  const reset = useHud((hud) => hud.resetPeakLoadFactor);
  // …
};
```

Next, [change how they look](../customising/).
