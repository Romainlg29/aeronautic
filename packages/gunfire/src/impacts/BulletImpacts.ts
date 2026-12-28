import {
  chromaticityRgb,
  createGlareUniforms,
  densityRatio,
  EffectTimer,
  extinction,
  glareScattered,
  isUnchanged,
  pickSettings,
  planckian,
  StatefulEffect,
  takeSettings,
  type Extinction,
  type GlareUniforms,
} from "@aeronautic/core";
import { Group, Vector3 } from "three";
import type { GunMesh, LineMesh } from "../gunMeshes";
import { Pool } from "../shots";
import {
  resolveBulletImpactsQuality,
  type BulletHit,
  type BulletImpactsOptions,
  type BulletImpactsQuality,
  type BulletImpactsState,
} from "./bulletImpactsOptions";
import {
  defaultBulletImpactsSettings,
  type BulletImpactsSettings,
} from "./bulletImpactsSettings";
import { createFleck } from "./flecks";
import { createImpactGeometries, createImpactMeshes } from "./impactMeshes";
import { throwFlecks, type StruckHit } from "./throwFlecks";

const UP = [0, 1, 0] as const;

/**
 * What rounds knock out of what they hit: sparks and a flash from metal, dust
 * from soil, a splash from water.
 *
 * Add `impacts.group` to the scene and call `hit()` where your app found that
 * a round went in. It needs three's `WebGPURenderer` (either backend). Every
 * default is a visual estimate.
 * @example
 * ```tsx
 * import { BulletImpacts } from "@aeronautic/gunfire";
 * import { Scene } from "three";
 *
 * const scene = new Scene();
 * const impacts = new BulletImpacts({ dustHeightMeters: 5 });
 *
 * scene.add(impacts.group);
 * impacts.hit({ surface: "soil", position: [0, 0, -200] });
 * ```
 */
export class BulletImpacts extends StatefulEffect<BulletImpactsState> {
  /** Goes in the scene */
  readonly group = new Group();

  /** The sparks' and the flashes' mesh */
  readonly light: LineMesh;

  /** The flashes' glare's mesh */
  readonly glare: GunMesh;

  /** The dust's, the water's and the smoke's mesh */
  readonly dust: LineMesh;

  /** How fast its clock runs, one being real time, over `effectClock`'s */
  timeScale = 1;

  protected _settings: BulletImpactsSettings = {};
  protected _state: BulletImpactsState = { active: false };

  /** The settings with their defaults. @internal */
  _values: Required<BulletImpactsSettings> = defaultBulletImpactsSettings();
  /** @internal */
  _quality: BulletImpactsQuality;
  /** @internal */
  readonly _flashes = new Pool(createFleck);
  /** @internal */
  readonly _sparks = new Pool(createFleck);
  /** @internal */
  readonly _jets = new Pool(createFleck);

  /** @internal */
  readonly _glareUniforms: GlareUniforms = createGlareUniforms();
  /** @internal */
  _extinction: Extinction = extinction(23_000);
  /** @internal */
  _scattered = 0;
  /** @internal */
  _sparkColor: readonly [number, number, number] = [1, 1, 1];

  /** Where the group is in the world. @internal */
  readonly _origin = new Vector3();
  /** @internal */
  readonly _timer = new EffectTimer();
  /** From `filmRate`. @internal */
  _filmRate = 1;
  /** @internal */
  _frameNumber = -1;

  constructor(options: BulletImpactsOptions = {}) {
    super();
    this.group.name = "BulletImpacts";
    this.group.userData.bulletImpacts = this;
    this._quality = resolveBulletImpactsQuality(options.quality);

    const meshes = createImpactMeshes(this, options.backdrop);

    this.light = meshes.light;
    this.glare = meshes.glare;
    this.dust = meshes.dust;
    this.group.add(this.dust, this.light, this.glare);
    this.setSettings(pickSettings(defaultBulletImpactsSettings(), options));
  }

  /** The settings as given, to the constructor or `setSettings` */
  get settings(): Readonly<BulletImpactsSettings> {
    return this._settings;
  }

  get state(): Readonly<BulletImpactsState> {
    return this._state;
  }

  get quality(): Readonly<BulletImpactsQuality> {
    return this._quality;
  }

  /**
   * Change the settings. It replaces them all: one left out goes back to its
   * default. What is in the air already keeps the size it was thrown with.
   * @param settings The settings
   */
  setSettings(settings: BulletImpactsSettings) {
    const values = takeSettings(defaultBulletImpactsSettings(), settings);

    this._settings = settings;
    this._values = values;
    this.timeScale = values.timeScale;
    this._sparkColor = chromaticityRgb(
      planckian(values.sparkTemperatureKelvin),
    );
    this._scattered = glareScattered(values);
    this._glareUniforms.age.value = 1 + (values.ageYears / 62.5) ** 4;
    this._glareUniforms.pigmentation.value = values.pigmentation;
    this._extinction = extinction(
      values.visibilityMeters,
      densityRatio(values.altitudeMeters),
    );
  }

  /**
   * Change how much is drawn.
   * @param quality A preset's name, or the fields over `high`
   */
  setQuality(quality?: BulletImpactsOptions["quality"]) {
    const next = resolveBulletImpactsQuality(quality);

    if (isUnchanged(this._quality, next)) return;

    this._quality = next;
    while (this._flashes.count > next.sparks) this._flashes.release(0);
    while (this._sparks.count > next.sparks) this._sparks.release(0);
    while (this._jets.count > next.jets) this._jets.release(0);

    const geometries = createImpactGeometries(next);

    for (const name of ["light", "glare", "dust"] as const) {
      this[name].geometry.dispose();
      this[name].geometry = geometries[name] as LineMesh["geometry"];
    }
  }

  /**
   * A round hit something, now.
   * @param hit What, where, and which way it faces
   */
  hit(hit: BulletHit) {
    throwFlecks(this, hit.surface, (struck) => this.place(hit, struck));
    this._report();
  }

  /** Take everything out of the air */
  clear() {
    this._flashes.count = 0;
    this._sparks.count = 0;
    this._jets.count = 0;
    this._report();
  }

  /** Free the GPU resources. It cannot be used afterwards */
  dispose() {
    this.clear();
    this.group.removeFromParent();

    // Out of a volume pass's scene too, if they were put there
    for (const mesh of [this.light, this.glare, this.dust]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }

  /** Say whether anything is left, when that changed. @internal */
  _report() {
    const active =
      this._flashes.count + this._sparks.count + this._jets.count > 0;

    if (active === this._state.active) return;

    this._state = { active };
    this._notify();
  }

  /** Put a hit in world axes, from the group: the group may move with its scene. */
  protected place(hit: BulletHit, struck: StruckHit) {
    const { at, normal, glance, carried } = struck;
    const frame = hit.object ?? this.group;

    this.group.updateWorldMatrix(true, false);
    frame.updateWorldMatrix(true, false);
    at.set(0, 0, 0);
    if (hit.position) at.fromArray(hit.position);
    at.applyMatrix4(frame.matrixWorld).sub(
      this._origin.setFromMatrixPosition(this.group.matrixWorld),
    );
    normal.fromArray(hit.normal ?? UP).transformDirection(frame.matrixWorld);

    if (hit.direction) {
      glance.fromArray(hit.direction).transformDirection(frame.matrixWorld);

      // Off the front of the surface, whichever way the normal was given
      if (glance.dot(normal) > 0) normal.negate();
      glance.reflect(normal);
    } else glance.copy(normal);

    carried.set(0, 0, 0);
    if (hit.velocityMetersPerSecond) {
      carried.fromArray(hit.velocityMetersPerSecond);
    }
    struck.scale = Math.max(hit.scale ?? 1, 0);
  }
}
