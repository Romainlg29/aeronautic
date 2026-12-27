---
title: Brightness
description: "The strokes in cd/m², and the scene's exposure."
---

`exposure` is the number one cd/m² is drawn as, as for the
[lights](../../../lights/guides/exposure/). It must match the scene's own light.
The default is EV100 15, a sunny day.

`luminanceCandelasPerSquareMeter` is the pilot's knob. The default, 8200, is the
2400 foot-lamberts it takes to be read over a sunlit cloud. At night it would
blind: turn it down to a few.

```tsx
import { exposureEv100 } from "@aeronautic/core";

const AtNight = () => (
  <Hud exposure={exposureEv100(3)} luminanceCandelasPerSquareMeter={5} />
);
```

A filmic tone map flattens what is near white, so over a bright sky the strokes
can look weaker than they are. Raise the luminance if they do.

`chromaticity` is the colour, 545 nm green by default.

## Small canvases

A real line is 1 mrad wide, less than a pixel on most screens. It is drawn at
least a pixel and a half wide, at its full luminance. Characters are 10 mrad
high; raise `characterHeightRadians` for a small canvas or a wide lens.

Next, [without React](../without-react/).
