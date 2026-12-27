---
title: On a model
description: "Fire from a node of the model, that moves as the gun does."
---

`target` puts a muzzle on an object of the model, and follows it every frame, as
a gun that comes out of its bay. With
[`@aeronautic/controls`](../../../controls/guides/model-metadata/), a model's own
marker is found by name:

```tsx
import { useAirframeAnchor } from "@aeronautic/controls/react";
import { Gunfire, GunfireMuzzle } from "@aeronautic/gunfire/react";

// Inside <Airframe>
const NoseGun = () => {
  const muzzle = useAirframeAnchor("FX_Gun_Muzzle_R");

  return (
    <Gunfire>
      <GunfireMuzzle target={muzzle?.node} />
    </Gunfire>
  );
};
```

## Which way it fires

Left out, `direction` is the way the aircraft points: a marker may be turned any
way in its model, so its own axes are not used. Give `direction` to aim in the
muzzle's own frame, as for a turret whose node turns:

```tsx
<GunfireMuzzle target={turret} direction={[0, 0, -1]} />
```

## Several muzzles

Each fires at `roundsPerMinute`, evenly out of step with the others.

Next, [without React](../without-react/).
