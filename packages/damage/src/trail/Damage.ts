import {
  canonicalFrame,
  isUnchanged,
  pickSettings,
  takeSettings,
  velocityThroughAir,
  type CapturedShape,
  type Flight,
} from "@aeronautic/core";
import { Matrix4, Object3D, Quaternion, Vector3 } from "three";
import { PuffEffect } from "../PuffEffect";
import { Skin } from "../skin/Skin";
import type { PlacedSkin } from "../skin/SkinFlow";
import {
  defaultDamageSettings,
  resolveDamageQuality,
  type DamageFlight,
  type DamageFrame,
  type DamageOptions,
  type DamagePoint,
  type DamagePointHandle,
  type DamageQuality,
  type DamageSettings,
  type DamageState,
} from "./damageOptions";
import { DamageTrail, SKIN_PUFFS, type TrailAir } from "./DamageTrail";

const turned = new Matrix4();
const attitude = new Quaternion();

/** The oncoming air, rewritten each frame. */
const stream = { speedMetersPerSecond: 0, cosAlpha: 1, sinAlpha: 0, flowZ: 0 };

const puffsOf = ({ points, puffs, flames }: DamageQuality) =>
  points * (puffs + flames + SKIN_PUFFS);

/**
 * Stylized damage: smoke and fire trailing from where an aircraft is hit.
 * Made to look good, not to be accurate.
 *
 * Add `damage.group` to the aircraft's model, and a point for each hit. It
 * needs three's `WebGPURenderer` (either backend).
 * @example
 * ```tsx
 * import { Damage } from "@aeronautic/damage";
 * import { Group } from "three";
 *
 * const jet = new Group();
 * const damage = new Damage({ airspeedMetersPerSecond: 180 });
 *
 * jet.add(damage.group);
 *
 * const engine = damage.addPoint({ at: [0.6, 0, 5], smoke: 0.5 });
 *
 * engine.update({ smoke: 1, fire: 1 });
 * ```
 */
export class Damage extends PuffEffect<DamageState> {
  /** The flight read every frame. null flies only the settings */
  flight: Flight | null;

  protected _settings: DamageSettings;
  protected _quality: DamageQuality;
  protected _state: DamageState = { points: 0, trails: 0 };
  protected readonly trails: DamageTrail[] = [];
  protected readonly frame = new Matrix4();
  protected flown: DamageFlight;

  /** The skin's frame to the group's */
  protected readonly skinFrame = new Matrix4();
  protected readonly placed: PlacedSkin = {
    skin: null,
    toWorld: new Matrix4(),
    toSkin: new Matrix4(),
  };

  protected readonly air: TrailAir;

  constructor(options: DamageOptions = {}) {
    const quality = resolveDamageQuality(options.quality);

    super({
      name: "Damage",
      puffs: puffsOf(quality),
      lights: quality.lights,
      backdrop: options.backdrop,
    });
    this.group.userData.damage = this;
    this.flight = options.flight ?? null;
    this._quality = quality;
    this._settings = {};
    this.flown = defaultDamageSettings();
    this.air = {
      timeSeconds: 0,
      velocity: new Vector3(),
      drift: new Vector3(),
      settings: defaultDamageSettings(),
      flames: quality.flames,
    };
    this.setSettings(options);
    this.setFrame(options.frame ?? options.capture?.frame ?? {});
    this.setCapture(options.capture ?? null);

    for (const point of options.points ?? []) this.addPoint(point);
  }

  /** The settings as given, to the constructor or `setSettings` */
  get settings(): Readonly<DamageSettings> {
    return this._settings;
  }

  get state(): Readonly<DamageState> {
    return this._state;
  }

  get quality(): Readonly<DamageQuality> {
    return this._quality;
  }

  /**
   * Change the settings. It replaces them all: one left out goes back to its
   * default.
   * @param settings The settings
   */
  setSettings(settings: DamageSettings) {
    const defaults = defaultDamageSettings();
    const taken = takeSettings(defaults, settings);

    this._settings = pickSettings(defaults, settings);
    this.flown = taken;
    this.air.settings = taken;
    this.timeScale = taken.timeScale;
    this.setLook(taken);
  }

  /**
   * Change how much is drawn. The smoke already in the air is cleared.
   * @param quality A preset's name, or the fields over `high`
   */
  setQuality(quality?: DamageOptions["quality"]) {
    const next = resolveDamageQuality(quality);

    if (isUnchanged(this._quality, next)) return;

    this._quality = next;
    this.air.flames = next.flames;
    this.layer.resize(puffsOf(next));
    this.lights.resize(next.lights);
    this.setLook(this.air.settings);
    this.clear();
  }

  /**
   * Move the aircraft's frame on the group.
   * @param frame Which ways are forward and up
   */
  setFrame(frame: DamageFrame) {
    this.frame.copy(canonicalFrame(frame));
  }

  /**
   * Have the smoke and the flames follow an aircraft's skin.
   * @param capture Its shape, from core's `readCapture`, or null for none
   */
  setCapture(capture: CapturedShape | null) {
    if (capture === (this.placed.skin?.capture ?? null)) return;

    this.placed.skin = capture && new Skin(capture);
    if (capture) this.skinFrame.copy(canonicalFrame(capture.frame));
  }

  /**
   * Hit the aircraft somewhere.
   * @param point Where, and how badly
   * @returns How to change it, and how to put it out
   */
  addPoint(point: DamagePoint): DamagePointHandle {
    const { trails } = this;

    trails.push(this.createTrail(point));
    this.dropOldest();
    this.count();

    // By its point: `clear` starts it on a new trail
    const find = () => trails.find((trail) => trail.point === point);

    return {
      update: (level) => find()?.setLevel(level),
      remove: () => {
        const trail = find();

        if (trail) trail.point = null;
        this.count();
      },
    };
  }

  /** Take all the smoke out of the air. The points go on smoking */
  clear() {
    const { trails } = this;
    let kept = 0;

    for (const { point, level } of trails) {
      if (point === null) continue;

      const trail = this.createTrail(point);

      trail.level = level;
      trails[kept++] = trail;
    }

    trails.length = kept;
    this.dropOldest();
    this.count();
  }

  /** @hot */
  protected step(deltaSeconds: number) {
    const { air, trails } = this;

    air.timeSeconds = this.timeSeconds;
    this.placeVelocity();
    this.placeSkin();
    air.drift.addScaledVector(air.velocity, -deltaSeconds);

    let kept = 0;

    for (const trail of trails) {
      if (trail.isGone(air)) continue;

      trails[kept++] = trail;
      this.placeSource(trail);
      trail.follow(air, this.placed);
      trail.emit(air);
    }

    trails.length = kept;
    this.count();
  }

  /** @hot */
  protected lay() {
    for (const trail of this.trails) {
      trail.laySmoke(this.layer, this.air);
      trail.layFire(this.layer, this.air);
    }
  }

  /** @hot */
  protected shine() {
    const { air, lights, timeSeconds, toGroup, trails } = this;

    for (const trail of trails) {
      lights.add(
        trail.source,
        trail.flicker(timeSeconds) * air.settings.lightIntensity,
        toGroup,
      );
    }
  }

  /** The aircraft's velocity through the air, in world axes. @hot */
  protected placeVelocity() {
    const flown = this.flight?.values ?? this.flown;
    const across = Math.cos(flown.sideslipRadians);

    turned.multiplyMatrices(this.group.matrixWorld, this.frame);
    turned.extractRotation(turned);
    attitude.setFromRotationMatrix(turned);
    stream.speedMetersPerSecond = Math.max(flown.airspeedMetersPerSecond, 0);
    stream.cosAlpha = Math.cos(flown.angleOfAttackRadians) * across;
    stream.sinAlpha = Math.sin(flown.angleOfAttackRadians) * across;
    stream.flowZ = Math.sin(flown.sideslipRadians);
    velocityThroughAir(stream, attitude, this.air.velocity);
  }

  /** @hot */
  protected placeSkin() {
    const { skin, toSkin, toWorld } = this.placed;

    if (skin === null) return;

    toWorld.multiplyMatrices(this.group.matrixWorld, this.skinFrame);

    // The group's origin only: where the skin's is from it stays
    toWorld.elements[12] -= this.group.matrixWorld.elements[12];
    toWorld.elements[13] -= this.group.matrixWorld.elements[13];
    toWorld.elements[14] -= this.group.matrixWorld.elements[14];
    toSkin.copy(toWorld).invert();
  }

  /** @hot */
  protected placeSource({ point, source }: DamageTrail) {
    if (point === null) return;

    const { matrixWorld } = this.group;

    if (point.at instanceof Object3D) {
      source.setFromMatrixPosition(point.at.matrixWorld);
    } else {
      source.fromArray(point.at).applyMatrix4(matrixWorld);
    }

    // From the group's origin: both are the world's
    source.x -= matrixWorld.elements[12];
    source.y -= matrixWorld.elements[13];
    source.z -= matrixWorld.elements[14];
  }

  protected createTrail(point: DamagePoint) {
    return new DamageTrail(point, this._quality.puffs, this.timeSeconds);
  }

  /** Past the most there may be, smoke whose point is out goes first. */
  protected dropOldest() {
    const { trails } = this;

    while (trails.length > this._quality.points) {
      const out = trails.findIndex(({ point }) => point === null);

      trails.splice(Math.max(out, 0), 1);
    }
  }

  /** Say how many there are, when it changed. */
  protected count() {
    let points = 0;

    for (const trail of this.trails) if (trail.point !== null) points++;

    const { trails } = this;

    if (this._state.points === points && this._state.trails === trails.length) {
      return;
    }

    this._state = { points, trails: trails.length };
    this._notify();
  }
}
