---
name: upgrade-names
description: >
  Use when upgrading an app from an older @aeronautic release whose names were snake_case (moist_air, plume_lod) or had
  short units (altitudeM, airspeedMPerS), whose settings were nested in air, look, params or
  profile props, whose flight prop was source, or whose components were ControlSurfaces, Ailerons or Dispenser; or when imports from an @aeronautic package fail after an
  upgrade with "has no exported member".
metadata:
  purpose: "The move to one API: the rename script, flattening the settings, parts as children, setSettings, and how to check the result."
  type: core
  library: "@aeronautic/core"
  library_version: "1.0.0-beta.4"
sources:
  - "Romainlg29/aeronautic:scripts/migrate/rename.mjs"
  - "Romainlg29/aeronautic:scripts/migrate/names.json"
  - "Romainlg29/aeronautic:apps/docs/content/docs/core/guides/upgrading.md"
---

# Upgrade to the current API

Every package changed at once, with no aliases: `moist_air` is `moistAir`, `altitudeM` is `altitudeMeters`,
`<ControlSurfaces>` is `<Airframe>`. Upgrade all `@aeronautic/*` packages together, rename with the script, then flatten.

## Setup

Commit first, so the script's work is a diff to read.

```sh
curl -O https://romainlg29.github.io/aeronautic/migrate/rename.mjs
curl -O https://romainlg29.github.io/aeronautic/migrate/names.json
node rename.mjs src
```

## Core Patterns

1. Run the script on every folder that uses the packages, tests included.
2. Run the app's formatter, then its typecheck: it finds every place left.
3. Fix those with the rules below. The [upgrade guide](https://romainlg29.github.io/aeronautic/docs/core/guides/upgrading/)
   has every prop and function, before and now.
4. Delete `rename.mjs` and `names.json`.

### What to do by hand

- **Flatten.** `air={{ altitudeMeters: 9000 }}` is `altitudeMeters={9000}`, and the same for `look`, `params`, `profile`,
  `program`, `airframe` and `flight={{…}}`. Class options are flat too.
- **Parts are children.** `engines` are `<ContrailEngine>`, `navigation` is `<NavigationLight>`, dispensers are
  `<CountermeasuresDispenser>`, `effects` are `<WingVaporCone>` and its siblings.
- **`source` is `flight`.** `flight={null}` flies on the props alone.
- **One setter.** `updateLook(…)`, `updateParams(…)`, `setAir(…)` are `setSettings({ ...effect.settings, … })`, which replaces all.
- **Commands are actions.** The `fire` counter is `ref.current.fire()` or `useCountermeasures((state) => state.fire)`.
- **Read once means `initial…`.** `initial` is `initialValues` on `<FlightProvider>`, `initialPlacement` on `<FlightModel>`.

```tsx
import { ContrailEngine, Contrails } from "@aeronautic/contrails/react";

// Was airframe={{ spanMeters: 14, engines: [[0, 0, 7]] }} air={{ altitudeMeters: 11_000 }}
export const Trails = () => (
  <Contrails spanMeters={14} altitudeMeters={11_000}>
    <ContrailEngine position={[0, 0, 7]} />
  </Contrails>
);
```

`@aeronautic/afterburner/tsl` and `@aeronautic/wing-vapor/tsl` are `/nodes` now, and the presets have dashes:
`"rocket-kerolox"`.

What measures a wing and works out its lift (`measureAirframe`, `liftCoefficient`, `trapezoidShape`, `WingShape`) comes from
`@aeronautic/core`, no longer from `@aeronautic/wing-vapor`. The script renames it but leaves the import: move that by hand.

The radar and infrared readers (`readRadarCrossSection`, `readInfraredSignature`, `infraredHeat`) come from
`@aeronautic/signatures`, no longer from `@aeronautic/core`, with the same names.

## Common Mistakes

- **Upgrading one package only.** They share types from `@aeronautic/core`: upgrade them together.
- **`setSettings` with one field.** The others go back to their defaults: spread `settings` first.
- **One child beside the defaults.** Any child replaces them: put `<LightsDefaults />` or its like back beside it.
- **Renaming glTF metadata.** A rig's extras (`ctrl_type`, `trailing_edge_down`) kept their names: they are in the models, not in the API.
- **Hand-writing an alias layer.** Rename the call sites: the script does most.

## Completion

- The typecheck passes, and no `@aeronautic` import has an underscore in it.
- No `source=`, `air={{`, `look={{` or `params={{` is left on our components.
- The app looks as it did.
