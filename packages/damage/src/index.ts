// Without React: the classes and their defaults. The components are in
// `@aeronautic/damage/react`

export { Explosions } from "./explosions/Explosions";
export {
  defaultExplosionsSettings,
  EXPLOSIONS_QUALITY,
  type ExplodedAircraft,
  type Explosion,
  type ExplosionShape,
  type ExplosionsOptions,
  type ExplosionsQuality,
  type ExplosionsQualityName,
  type ExplosionsSettings,
  type ExplosionsState,
} from "./explosions/explosionsOptions";
export { HitMap } from "./hitMap/HitMap";
export type {
  HitMapBurst,
  HitMapContents,
  HitMapHit,
  HitMapShot,
} from "./hitMap/hitMapTypes";
export { readHitMap } from "./hitMap/readHitMap";
export { Damage } from "./trail/Damage";
export {
  DAMAGE_QUALITY,
  defaultDamageSettings,
  type DamageFlight,
  type DamageFrame,
  type DamageLevel,
  type DamageOptions,
  type DamagePoint,
  type DamagePointHandle,
  type DamageQuality,
  type DamageQualityName,
  type DamageSettings,
  type DamageShape,
  type DamageState,
} from "./trail/damageOptions";
export type { PuffLook } from "./look";
