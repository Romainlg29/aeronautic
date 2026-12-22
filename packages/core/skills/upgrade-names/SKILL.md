---
name: upgrade-names
description: >
  Use when upgrading an app from an older @aeronautic release whose names were snake_case (moist_air, plume_lod) or had
  short units (altitudeM, airspeedMPerS, throttle in thrustN), or when imports from an @aeronautic package fail after an
  upgrade with "has no exported member".
metadata:
  purpose: "The one-time move to camelCase names with whole units: the rename script, the functions whose arguments changed, and how to check the result."
  type: core
  library: "@aeronautic/core"
  library_version: "0.3.0"
sources:
  - "Romainlg29/aeronautic:scripts/migrate/rename.mjs"
  - "Romainlg29/aeronautic:scripts/migrate/names.json"
  - "Romainlg29/aeronautic:apps/docs/content/docs/core/guides/upgrading.md"
---

# Upgrade to the camelCase names

Every package changed names at once, with no aliases: `moist_air` is `moistAir`, `altitudeM` is `altitudeMeters`.
Upgrade all `@aeronautic/*` packages together, then rename.

## Setup

Commit first, so the script's work is a diff to read.

```sh
curl -O https://romainlg29.github.io/aeronautic/migrate/rename.mjs
curl -O https://romainlg29.github.io/aeronautic/migrate/names.json
node rename.mjs src
```

## Core Patterns

1. Run the script on every folder that uses the packages, tests included.
2. Run the app's formatter, then its typecheck.
3. Fix what is left by hand: a function that took many numbers in a row takes them by name now. The
   [upgrade guide](https://romainlg29.github.io/aeronautic/docs/core/guides/upgrading/) lists each one, before and now.
4. Delete `rename.mjs` and `names.json`.

The components kept their props, under the new names. `@aeronautic/afterburner/tsl` and `@aeronautic/wing-vapor/tsl` are
`/nodes` now, and the presets have dashes: `"rocket-kerolox"`.

## Common Mistakes

- **Upgrading one package only.** They share types from `@aeronautic/core`: upgrade them together.
- **Renaming glTF metadata.** A rig's extras (`ctrl_type`, `trailing_edge_down`) kept their names: they are in the models, not in the API.
- **Hand-writing an alias layer.** Rename the call sites: the script does all but a few.

## Completion

- The typecheck passes, and no `@aeronautic` import has an underscore in it.
- The app looks as it did: only names changed.
