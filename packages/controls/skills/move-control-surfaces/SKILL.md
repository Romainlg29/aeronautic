---
name: move-control-surfaces
description: >
  Use when a loaded aircraft model in three.js or React Three Fiber should move its parts: ailerons, elevons, elevators,
  rudders, flaps, air brakes, landing gear, cockpit stick, engine nozzles and thrust vectoring, from a flight or by hand;
  when reading a rig's metadata, attaching things to a part, or when a surface turns about the wrong edge or the wrong way.
metadata:
  purpose: "Documents @aeronautic/controls: Airframe and its part components, AirframeEngine and vectoring, how parts are found from a rig or from names, driving them by hand, and the vanilla Airframe."
  type: framework
  framework: "react"
  library: "@aeronautic/controls"
  library_version: "1.0.0-beta.0"
sources:
  - "Romainlg29/aeronautic:packages/controls/src/Airframe.ts"
  - "Romainlg29/aeronautic:packages/controls/src/react/AirframeParts.tsx"
requires:
  - "@aeronautic/core#share-one-flight"
---

# Control surfaces

The package finds the moving parts of a model, by its rig or by its meshes' names, and moves them from the flight: the
stick, the pedals, the flaps, the gear, the throttle.

## Setup

```sh
pnpm add @aeronautic/controls@beta @aeronautic/core@beta three@~0.188
```

```tsx
import { Airframe } from "@aeronautic/controls/react";
import { FlightProvider } from "@aeronautic/core/react";
import { useLoader } from "@react-three/fiber";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export const Fighter = ({ url }: { url: string }) => {
  const { scene, animations } = useLoader(GLTFLoader, url);

  return (
    <FlightProvider initialValues={{ gear: 1 }}>
      <primitive object={scene} />
      <Airframe object={scene} animations={animations} />
    </FlightProvider>
  );
};
```

Then write `pitch`, `roll`, `yaw`, `flaps`, `airbrake`, `gear` and `throttle` to the flight.

## Core Patterns

### Choose what moves

Without children `<Airframe>` drives everything a fighter has, `<AirframeDefaults>`. For your own set, put the parts inside:
a part left out stays at rest.

```tsx
import { Afterburner } from "@aeronautic/afterburner/react";
import {
  Airframe,
  AirframeAilerons,
  AirframeElevators,
  AirframeEngine,
  AirframeGear,
  AirframeRudders,
} from "@aeronautic/controls/react";
import type { Object3D } from "three";

export const Trainer = ({ model }: { model: Object3D }) => (
  <Airframe object={model}>
    <AirframeAilerons rate={60} />
    <AirframeElevators />
    <AirframeRudders from={(flight) => flight.yaw * 0.8} />
    <AirframeGear />
    <AirframeEngine side="centre" vectoring={{ pitch: 5 }}>
      <Afterburner />
    </AirframeEngine>
  </Airframe>
);
```

- `from` answers in the part's own terms: a share of its throw (-1 to 1) for what deflects, of its travel (0 to 1) for
  what opens, degrees for leading-edge flaps. It is read in the frame, so write it inline.
- `rate` is in the part's unit a second. `side`, `parts`, `group` and `filter` pick which parts it takes.
- What sits in an `<AirframeEngine>` sits on its exhaust, turns with the nozzle and runs at its throttle.

To keep everything and light the engines, `<AirframeDefaults><Afterburner /></AirframeDefaults>`: its children go on each
engine's exhaust, and its props are the engines'.

### By hand

```ts
import { Airframe, fighterControls } from "@aeronautic/controls";
import { Flight } from "@aeronautic/core";
import type { Object3D } from "three";

export const rigByHand = (model: Object3D) => {
  const flight = new Flight();
  const rig = new Airframe(model, { flight });

  fighterControls(rig);
  rig.set("CTRL_Rudder_L", -10); // degrees, over its drive; null gives it back
  rig.setGroup("canopy", 1); // a share of its travel

  return (deltaSeconds: number) => rig.update(deltaSeconds);
};
```

In React the rig is the `<Airframe>`'s ref, or `useAirframe()` inside it:

```tsx
import { useAirframe } from "@aeronautic/controls/react";
import { useEffect } from "react";

// A child of <Airframe>
export const Canopy = ({ isOpen }: { isOpen: boolean }) => {
  const setClip = useAirframe((airframe) => airframe.setClip);

  useEffect(() => {
    setClip("ANIM_Canopy_Open", isOpen ? 1 : 0);
  }, [setClip, isOpen]);

  return null;
};
```

### Read and attach

`useAirframePart("CTRL_Rudder_L")` and `useAirframeAnchor("FX_Gun_Muzzle_R")` give a part or an effect's anchor with every extra its
model gave it. `<AirframeAttach part="…">` or `<AirframeAttach anchor="…">` puts its children there, moving with it.

### How parts are found

A rig's `CTRL_` nodes, with extras such as `min`, `max`, `unit` and `positive`, are used as they are. With no rig, meshes
named `Elevon_L`, `rudder.001` or `LEFlap_Inner_R` are found by name and hinged on the edge they turn about. That inserts
a pivot in the scene graph: pass `names: false` to keep it unchanged.

## Common Mistakes

- **Nothing moves.** The names match no part: print `rig.surfaces`, then name the meshes, or give `parts` and `filter`.
- **A surface goes the wrong way.** Its rig's `positive` is missing or wrong: positive is trailing edge down.
- **Everything is mirrored or on its side.** The model does not fly along -Z: give `forward` and `up`.
- **Setting `rotation` on a surface yourself.** The rig writes it each frame: use `rig.set`.
- **Renaming a rig's extras to camelCase.** `ctrl_type` and `deg_per_unit` are the model's format: leave them.

## Completion

- Stick right: the right aileron's trailing edge goes up, the left's down.
- The gear and the nozzles follow the flight, at their own rates.
