---
"@aeronautic/countermeasures": minor
"@aeronautic/core": minor
"@aeronautic/contrails": patch
---

Flares, their smoke and chaff are carried by the wake of the aircraft that drops them. Give `<Countermeasures>` its `massKilograms` and `spanMeters`, which a captured shape has, and its `loadFactor` or a shared flight: a heavier aircraft or a harder pull throws them down faster. By default the wake is a 20 t fighter's, 14 m across, so chaff no longer hangs where it was let go. `massKilograms: 0` brings that back.

The wake's formulas, `wake`, `wakeDescent`, `linkTime` and `buoyancyFrequency`, are now in `@aeronautic/core`. `@aeronautic/contrails/physics` still exports them.
