// Without React: the guns themselves, and the defaults. The components are in
// `@aeronautic/gunfire/react`

export { Gunfire } from "./Gunfire";
export {
  GUNFIRE_QUALITY,
  resolveGunfireQuality,
  type GunfireFrame,
  type GunfireOptions,
  type GunfireQuality,
  type GunfireQualityName,
  type GunfireState,
  type Muzzle,
  type StopTracer,
} from "./gunfireOptions";
export {
  defaultGunfireSettings,
  type GunfireAir,
  type GunfireFlash,
  type GunfireLook,
  type GunfireRate,
  type GunfireSettings,
  type GunfireSmoke,
  type GunfireTracer,
} from "./gunfireSettings";
export { BulletImpacts } from "./impacts/BulletImpacts";
export {
  BULLET_IMPACTS_QUALITY,
  type BulletHit,
  type BulletImpactsOptions,
  type BulletImpactsQuality,
  type BulletImpactsQualityName,
  type BulletImpactsState,
  type ImpactSurface,
} from "./impacts/bulletImpactsOptions";
export {
  defaultBulletImpactsSettings,
  type BulletImpactsSettings,
  type ImpactAir,
  type ImpactDust,
  type ImpactSparks,
  type ImpactSplash,
} from "./impacts/bulletImpactsSettings";
