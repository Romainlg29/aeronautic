// Without React: the lights themselves, and the defaults. The component is
// in `@aeronautic/lights/react`, the physics behind it in
// `@aeronautic/lights/physics`

export { Lights } from "./Lights";
export type {
  LightsAirframe,
  LightsFrame,
  LightsOptions,
} from "./lightsOptions";
export {
  defaultAnticollision,
  defaultLightSwitches,
  defaultLightsAir,
  defaultLightsIlluminate,
  defaultLightsLook,
  defaultNavigation,
  LIGHTS_QUALITY,
  resolveLightsQuality,
  type AntiCollisionDials,
  type AntiCollisionLight,
  type BeamLight,
  type LightMount,
  type LightsAir,
  type LightsIlluminate,
  type LightsLook,
  type LightsQuality,
  type LightsQualityName,
  type LightsSwitches,
  type NavigationDials,
  type NavigationLight,
} from "./types";
export { LAMP, type Lamp, type LampName } from "./beam";
export { exposureEv100 } from "@aeronautic/core";
