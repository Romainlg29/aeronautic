import {
  createQuadGeometry,
  DepthSort,
  EFFECT_RENDER_ORDER,
  EffectTimer,
  isUnchanged,
  pickSettings,
  StatefulEffect,
  SteadyVelocity,
  takeSettings,
  writeSceneFog,
} from "@aeronautic/core";
import {
  Mesh,
  Plane,
  Vector3,
  type Camera,
  type InstancedBufferGeometry,
  type Object3D,
} from "three";
import type { MeshBasicNodeMaterial, WebGPURenderer } from "three/webgpu";
import type { WingVapor } from "../WingVapor";
import { drawSpray } from "./drawSpray";
import { sprayExtinction, sprayFallSpeed } from "./lifted";
import { stepSpray } from "./liftSpray";
import {
  defaultSeaSpraySettings,
  resolveSeaSprayQuality,
  type SeaSprayOptions,
  type SeaSprayQuality,
  type SeaSpraySettings,
  type SeaSprayState,
} from "./seaSprayOptions";
import { SeaWash } from "./SeaWash";
import {
  createSprayMaterial,
  createSprayUniforms,
  SPRAY_ATTRIBUTES,
} from "./sprayMaterial";
import { SprayPool } from "./SprayPool";

/** A jump faster than this is the aircraft moved, not flown */
const FASTEST_METERS_PER_SECOND = 1000;

/** Spray is a sea-level affair: the day hardly moves how fast it falls */
const SEA_LEVEL_DENSITY = 1.225;

/**
 * The water an aircraft's wake tears off the sea in a low pass: from the wing
 * its `WingVapor` flies, how hard it lifts and how near the water it is.
 *
 * Add `spray.mesh` to the scene, not to the aircraft: the spray stays behind.
 * The vapor's own mesh has to be in the scene too, as its lift is worked out
 * there. It needs three's `WebGPURenderer`, either backend.
 * @example
 * ```tsx
 * import { SeaSpray, WingVapor } from "@aeronautic/wing-vapor";
 * import { Group, Scene } from "three";
 *
 * const scene = new Scene();
 * const jet = new Group();
 * const vapor = new WingVapor({ object: jet, angleOfAttackRadians: 0.1 });
 * const spray = new SeaSpray({ vapor, seaY: 0 });
 *
 * scene.add(jet, vapor.mesh, spray.mesh);
 * ```
 */
export class SeaSpray extends StatefulEffect<SeaSprayState> {
  /** Goes in the scene. Its `userData.seaSpray` is this */
  readonly mesh: Mesh<InstancedBufferGeometry, MeshBasicNodeMaterial>;

  /** The vapor of the wing that lifts it */
  readonly vapor: WingVapor;

  /** How fast its clock runs, one being real time, over `effectClock`'s */
  timeScale = 1;

  protected _settings: SeaSpraySettings = {};
  protected _state: SeaSprayState = { isLifting: false };

  /** The settings with their defaults. @internal */
  _values: Required<SeaSpraySettings> = defaultSeaSpraySettings();
  /** @internal */
  _quality: SeaSprayQuality;
  /** @internal */
  _pool: SprayPool;
  /** @internal */
  _order: DepthSort;
  /** @internal */
  _places!: Float32Array;
  /** @internal */
  _optics!: Float32Array;
  /** @internal */
  _extinction = 0;
  /** @internal */
  _fallMetersPerSecond = 0;

  /** @internal */
  readonly _wash = new SeaWash();
  /** @internal */
  readonly _sea = new Plane(new Vector3(0, 1, 0), 0);
  /** How far the wind has gone since the clock started. @internal */
  readonly _drift = new Vector3();
  /** Where the wing's wake was a frame ago. @internal */
  readonly _last = new Vector3();
  /** @internal */
  readonly _velocity = new SteadyVelocity(FASTEST_METERS_PER_SECOND);
  /** Flown since the last puff was left. @internal */
  _owedMeters = 0;
  /** @internal */
  readonly _timer = new EffectTimer();
  /** @internal */
  _frameNumber = -1;

  protected readonly _uniforms = createSprayUniforms();

  constructor(options: SeaSprayOptions) {
    super();
    this.vapor = options.vapor;
    this._quality = resolveSeaSprayQuality(options.quality);
    this._pool = new SprayPool(this._quality.puffs);
    this._order = new DepthSort(this._pool.capacity);
    this.mesh = new Mesh(
      this.createGeometry(),
      createSprayMaterial(this._uniforms, options.backdrop),
    );
    this.mesh.name = "SeaSpray";
    this.mesh.userData.seaSpray = this;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = EFFECT_RENDER_ORDER;
    this.mesh.onBeforeRender = (renderer, scene, camera) => {
      stepSpray(this, (renderer as unknown as WebGPURenderer).info.frame);
      this.light(scene, camera);
      drawSpray(this, camera);
    };
    this.setSettings(pickSettings(defaultSeaSpraySettings(), options));
  }

  /** The settings as given, to the constructor or `setSettings` */
  get settings(): Readonly<SeaSpraySettings> {
    return this._settings;
  }

  get state(): Readonly<SeaSprayState> {
    return this._state;
  }

  get quality(): Readonly<SeaSprayQuality> {
    return this._quality;
  }

  /**
   * Change the settings. It replaces them all: one left out goes back to its
   * default. To change one, spread the others:
   * `setSettings({ ...spray.settings, isOverWater: false })`.
   * @param settings The settings
   */
  setSettings(settings: SeaSpraySettings) {
    const values = takeSettings(defaultSeaSpraySettings(), settings);

    this._settings = settings;
    this._values = values;
    this.timeScale = values.timeScale;
    this._extinction = sprayExtinction(values.dropMeters);
    this._fallMetersPerSecond = sprayFallSpeed(
      values.dropMeters,
      SEA_LEVEL_DENSITY,
    );
  }

  /**
   * Change how finely it is drawn. What is in the air goes.
   * @param quality A preset's name, or the fields over `high`
   */
  setQuality(quality?: SeaSprayOptions["quality"]) {
    const next = resolveSeaSprayQuality(quality);

    if (isUnchanged(this._quality, next)) return;

    this._quality = next;
    this._pool = new SprayPool(next.puffs);
    this._order = new DepthSort(this._pool.capacity);
    this.mesh.geometry.dispose();
    this.mesh.geometry = this.createGeometry();
  }

  /**
   * Take the spray out of the air: call it after moving the aircraft somewhere
   * else.
   */
  clear() {
    this._pool.clear();
    this._velocity.reset();
    this._drift.set(0, 0, 0);
    this._owedMeters = 0;
    this._report(false);
  }

  /** Free the GPU resources. It cannot be used afterwards */
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }

  /** @internal */
  _report(isLifting: boolean) {
    if (this._state.isLifting === isLifting) return;

    this._state = { isLifting };
    this._notify();
  }

  /** The vapor's own light, as this camera sees it. @hot */
  protected light(scene: Object3D, camera: Camera) {
    const { sunView, sun, sky, fog } = this._uniforms;
    const { uniforms, _look: look } = this.vapor;
    const exposure = uniforms.exposure.value;

    sunView.value
      .fromArray(look.sunDirection)
      .transformDirection(camera.matrixWorldInverse);
    sun.value.copy(uniforms.sun.value).multiplyScalar(exposure);
    sky.value.copy(uniforms.sky.value).multiplyScalar(exposure);
    writeSceneFog(fog, scene);
  }

  protected createGeometry() {
    const geometry = createQuadGeometry(
      "puff",
      this._pool.capacity,
      SPRAY_ATTRIBUTES,
    );

    this._places = geometry.getAttribute("sprayPlace").array as Float32Array;
    this._optics = geometry.getAttribute("sprayOptics").array as Float32Array;

    return geometry;
  }
}
