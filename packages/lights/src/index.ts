// Without React: the lights themselves, and the defaults. The component is
// in `@aeronautic/lights/react`, the physics behind it in
// `@aeronautic/lights/physics`

export { Lights } from "./Lights";
export {
  defaultLightsSettings,
  type LightsFrame,
  type LightsOptions,
  type LightsSettings,
  type LightsState,
} from "./lightsOptions";
export {
  LIGHTS_QUALITY,
  resolveLightsQuality,
  type AntiCollisionLightOptions,
  type LandingLightOptions,
  type LightMount,
  type LightOptions,
  type LightsAir,
  type LightsLook,
  type LightsQuality,
  type LightsQualityName,
  type MountedLight,
  type NavigationLightOptions,
} from "./types";
export { LAMP, type Lamp, type LampName } from "./beam";
export { exposureEv100 } from "@aeronautic/core";
