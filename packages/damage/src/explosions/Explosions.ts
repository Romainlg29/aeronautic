import { isUnchanged, pickSettings, takeSettings } from "@aeronautic/core";
import { Vector3 } from "three";
import { PuffEffect } from "../PuffEffect";
import {
  defaultExplosionsSettings,
  resolveExplosionsQuality,
  type Explosion,
  type ExplosionsOptions,
  type ExplosionsQuality,
  type ExplosionsSettings,
  type ExplosionsState,
} from "./explosionsOptions";
import {
  explosionPuffs,
  layExplosion,
  lightExplosion,
  type Blast,
  type BlastContext,
} from "./layExplosion";
import { aircraftMiddle, aircraftReach, layStarts } from "./layStarts";

/**
 * Stylized explosions: a flash, a fireball with burning pieces and sparks
 * thrown out of it, and the smoke it leaves. Made to look good, not to be
 * accurate.
 *
 * Add `explosions.group` to the scene and call `explode()`. It needs three's
 * `WebGPURenderer` (either backend).
 * @example
 * ```tsx
 * import { Explosions } from "@aeronautic/damage";
 * import { Scene } from "three";
 *
 * const scene = new Scene();
 * const explosions = new Explosions({ radiusMeters: 15 });
 *
 * scene.add(explosions.group);
 * explosions.explode({ position: [0, 50, -200] });
 * ```
 */
export class Explosions extends PuffEffect<ExplosionsState> {
  protected _settings: ExplosionsSettings;
  protected _quality: ExplosionsQuality;
  protected _state: ExplosionsState = { active: 0 };
  protected readonly blasts: Blast[] = [];
  protected readonly lightAt = new Vector3();
  protected readonly context: BlastContext;

  constructor(options: ExplosionsOptions = {}) {
    const quality = resolveExplosionsQuality(options.quality);

    super({
      name: "Explosions",
      puffs: explosionPuffs(quality),
      lights: quality.lights,
      backdrop: options.backdrop,
    });
    this.group.userData.explosions = this;
    this._quality = quality;
    this._settings = {};
    this.context = {
      layer: this.layer,
      settings: defaultExplosionsSettings(),
      quality,
    };
    this.setSettings(options);
  }

  /** The settings as given, to the constructor or `setSettings` */
  get settings(): Readonly<ExplosionsSettings> {
    return this._settings;
  }

  get state(): Readonly<ExplosionsState> {
    return this._state;
  }

  get quality(): Readonly<ExplosionsQuality> {
    return this._quality;
  }

  /**
   * Change the settings. It replaces them all: one left out goes back to its
   * default.
   * @param settings The settings
   */
  setSettings(settings: ExplosionsSettings) {
    const defaults = defaultExplosionsSettings();
    const taken = takeSettings(defaults, settings);

    this._settings = pickSettings(defaults, settings);
    this.context.settings = taken;
    this.timeScale = taken.timeScale;
    this.setLook(taken);
  }

  /**
   * Change how much is drawn.
   * @param quality A preset's name, or the fields over `high`
   */
  setQuality(quality?: ExplosionsOptions["quality"]) {
    const next = resolveExplosionsQuality(quality);

    if (isUnchanged(this._quality, next)) return;

    this._quality = next;
    this.context.quality = next;
    this.layer.resize(explosionPuffs(next));
    this.lights.resize(next.lights);
    this.setLook(this.context.settings);
    this.dropOldest(next.explosions);
  }

  /**
   * Set one off, now.
   * @param explosion Where, how big, and how fast it was going
   */
  explode({
    position,
    aircraft,
    scale = 1,
    velocityMetersPerSecond = [0, 0, 0],
    seed = Math.random() * 2 ** 31,
  }: Explosion = {}) {
    const { group, blasts } = this;

    this.dropOldest(this._quality.explosions - 1);
    group.updateWorldMatrix(true, false);

    const middle =
      aircraft && position === undefined
        ? aircraftMiddle(aircraft)
        : group.localToWorld(new Vector3(...(position ?? [0, 0, 0])));

    blasts.push({
      starts: aircraft ? layStarts(aircraft, middle, seed) : null,
      reachMeters: aircraft ? aircraftReach(aircraft) : null,

      // In world axes, but from the group: the group may move with its scene
      position: middle
        .clone()
        .sub(new Vector3().setFromMatrixPosition(group.matrixWorld)),
      velocity: new Vector3(...velocityMetersPerSecond),
      scale,
      seed,
      bornSeconds: this.timeSeconds,
    });
    this.count();
  }

  /** Take every explosion and its smoke away */
  clear() {
    this.dropOldest(0);
    this.count();
  }

  /** @hot */
  protected step() {
    const { blasts, timeSeconds } = this;
    const { smokeSeconds } = this.context.settings;
    let kept = 0;

    for (const blast of blasts) {
      if (timeSeconds - blast.bornSeconds < smokeSeconds) {
        blasts[kept++] = blast;
      }
    }

    blasts.length = kept;
    this.count();
  }

  /** @hot */
  protected lay() {
    for (const blast of this.blasts) {
      layExplosion(blast, this.timeSeconds - blast.bornSeconds, this.context);
    }
  }

  /** The newest first: it is the brightest. @hot */
  protected shine() {
    const { blasts, context, lightAt, lights, timeSeconds, toGroup } = this;

    for (let index = blasts.length - 1; index >= 0; index--) {
      const blast = blasts[index];
      const candelas = lightExplosion(
        blast,
        timeSeconds - blast.bornSeconds,
        context,
        lightAt,
      );

      lights.add(lightAt, candelas, toGroup);
    }
  }

  protected dropOldest(most: number) {
    this.blasts.splice(0, Math.max(this.blasts.length - Math.max(most, 0), 0));
  }

  /** Say how many there are, when it changed. */
  protected count() {
    if (this._state.active === this.blasts.length) return;

    this._state = { active: this.blasts.length };
    this._notify();
  }
}
