import type { AfterburnerBatch } from "@aeronautic/afterburner";
import type { Contrails, MissileSmoke } from "@aeronautic/contrails";
import {
  type Countermeasures,
  defaultCountermeasuresSettings,
} from "@aeronautic/countermeasures";
import type { Damage, Explosions } from "@aeronautic/damage";
import type { BulletImpacts } from "@aeronautic/gunfire";
import { defaultLightsSettings, type Lights } from "@aeronautic/lights";
import type { Rotor } from "@aeronautic/rotor";
import type { Tires } from "@aeronautic/tires";
import type { WingVapor } from "@aeronautic/wing-vapor";
import { Color, type Object3D, type Vector3Tuple } from "three";
import {
  DAY_LUMINANCE_EXPOSURE,
  DAY_PLUME_EXPOSURE,
  type SkyLook,
  type SkyPalette,
} from "./skies";

const FADE_SECONDS = 0.6;

/** What each is exposed at when it is not told. */
const LIGHTS_EXPOSURE = defaultLightsSettings().exposure;
const FLARES_EXPOSURE = defaultCountermeasuresSettings().exposure;

/** What the effects leave on their meshes, to be found by. */
type Effects = {
  afterburnerBatch?: AfterburnerBatch;
  wingVapor?: WingVapor;
  contrails?: Contrails;
  missileSmoke?: MissileSmoke;
  lights?: Lights;
  countermeasures?: Countermeasures;
  explosions?: Explosions;
  bulletImpacts?: BulletImpacts;
  damage?: Damage;
  rotor?: Rotor;
  tires?: Tires;
};

const mix = (from: number, to: number, share: number) =>
  from + (to - from) * share;

const mixRgb = (
  from: Vector3Tuple,
  to: Vector3Tuple,
  share: number,
): Vector3Tuple => [
  mix(from[0], to[0], share),
  mix(from[1], to[1], share),
  mix(from[2], to[2], share),
];

const mixLook = (from: SkyLook, to: SkyLook, share: number): SkyLook => ({
  sunColor: mixRgb(from.sunColor, to.sunColor, share),
  sunIntensity: mix(from.sunIntensity, to.sunIntensity, share),
  skyColor: mixRgb(from.skyColor, to.skyColor, share),
  skyIntensity: mix(from.skyIntensity, to.skyIntensity, share),
});

/**
 * An exposure under the sky, from the one at night, eased in stops. A camera
 * stopped down further than the day needs, for a rocket, stays there.
 */
const exposureUnder = (night: number, day: number, share: number) =>
  night * (Math.min(night, day) / night) ** share;

/**
 * A sky that fades between night and day, and the light it puts on the
 * effects under it: each one's exposure and what its smoke or ice scatters.
 */
export class SkyLight {
  readonly background = new Color();
  readonly grid = new Color();
  readonly sunColor = new Color();

  /** How far it is to day, 0 to 1. */
  share: number;
  look: SkyLook;

  protected readonly night: SkyPalette;
  protected readonly day: SkyPalette;
  protected readonly from = new Color();

  /** Each effect's exposure at night, and the one last written to it. */
  protected readonly nights = new WeakMap<object, number>();
  protected readonly written = new WeakMap<object, number>();

  constructor(night: SkyPalette, day: SkyPalette, share: number) {
    this.night = night;
    this.day = day;
    this.share = share;
    this.look = mixLook(night.look, day.look, share);
    this.tint();
  }

  /**
   * Moves towards the day or the night.
   * @param day Which one
   * @param deltaSeconds The frame's length
   * @hot
   */
  fade(day: boolean, deltaSeconds: number) {
    const goal = day ? 1 : 0;

    if (this.share === goal) return;

    const step = Math.min(deltaSeconds / FADE_SECONDS, 1);

    this.share += Math.max(-step, Math.min(step, goal - this.share));
    this.look = mixLook(this.night.look, this.day.look, this.share);
    this.tint();
  }

  /** A strength between the night's and the day's. */
  strength(name: "hemisphereIntensity" | "sunIntensity" | "reflections") {
    return mix(this.night[name], this.day[name], this.share);
  }

  /**
   * Lights an effect as the sky does, wherever it is in the scene. An arrow
   * held by the sky, so a traversal makes no function each frame.
   * @hot
   */
  readonly illuminate = (object: Object3D) => {
    const effects = object.userData as Effects;

    if (effects.afterburnerBatch) this.exposePlume(effects.afterburnerBatch);
    if (effects.lights) this.exposeLamps(effects.lights, LIGHTS_EXPOSURE);

    if (effects.countermeasures) {
      this.exposeLamps(effects.countermeasures, FLARES_EXPOSURE);
      this.shine(effects.countermeasures);
    }

    if (effects.wingVapor) this.shine(effects.wingVapor);
    if (effects.contrails) this.shine(effects.contrails);
    if (effects.explosions) this.shine(effects.explosions);
    if (effects.bulletImpacts) this.shine(effects.bulletImpacts);
    if (effects.damage) this.shine(effects.damage);
    if (effects.rotor) this.shine(effects.rotor);
    if (effects.tires) this.shine(effects.tires);
    if (effects.missileSmoke) this.shine(effects.missileSmoke);
  };

  protected tint() {
    const { night, day, share, from } = this;

    this.background.set(day.background);
    this.background.lerpColors(
      from.set(night.background),
      this.background,
      share,
    );
    this.grid.set(day.grid);
    this.grid.lerpColors(from.set(night.grid), this.grid, share);
    this.sunColor.set(day.sunColor);
    this.sunColor.lerpColors(from.set(night.sunColor), this.sunColor, share);
  }

  protected exposePlume(batch: AfterburnerBatch) {
    const current = batch.profile.exposure;
    const exposure = this.exposureOf(batch, current, DAY_PLUME_EXPOSURE);

    if (exposure !== current) {
      batch.setSettings({ ...batch.settings, exposure });
    }
  }

  protected exposeLamps(lamps: Lights | Countermeasures, unset: number) {
    const current = lamps.settings.exposure ?? unset;
    const exposure = this.exposureOf(lamps, current, DAY_LUMINANCE_EXPOSURE);

    if (exposure !== current) {
      lamps.setSettings({ ...lamps.settings, exposure });
    }
  }

  /** An exposure the sky did not write is the effect's own, for the night. */
  protected exposureOf(effect: object, current: number, day: number) {
    if (current !== this.written.get(effect)) this.nights.set(effect, current);

    const night = this.nights.get(effect) ?? current;
    const exposure = exposureUnder(night, day, this.share);

    this.written.set(effect, exposure);

    return exposure;
  }

  protected shine(
    effect:
      | WingVapor
      | Contrails
      | MissileSmoke
      | Countermeasures
      | Tires
      | Rotor
      | Explosions
      | BulletImpacts
      | Damage,
  ) {
    // Read back: new props from React take the sky's light off again
    if (effect.settings.sunColor === this.look.sunColor) return;

    effect.setSettings({ ...effect.settings, ...this.look });
  }
}
