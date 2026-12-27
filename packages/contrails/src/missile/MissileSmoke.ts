import {
  EFFECT_RENDER_ORDER,
  EffectTimer,
  isUnchanged,
  moistAir,
  pickSettings,
  StatefulEffect,
  takeSettings,
  type Flight,
  type SceneBackdrop,
} from "@aeronautic/core";
import {
  Mesh,
  Vector3,
  type BufferGeometry,
  type DataArrayTexture,
  type Object3D,
} from "three";
import type { MeshBasicNodeMaterial } from "three/webgpu";
import {
  createContrailUniforms,
  type ContrailUniforms,
} from "../contrailUniforms";
import { writeLook } from "../look";
import { createContrailMaterial } from "../material";
import { createPuffGeometry, createPuffTexture } from "../puffGeometry";
import {
  defaultContrailAir,
  type ContrailAir,
  type ContrailLook,
} from "../types";
import {
  defaultMissileSmokeSettings,
  resolveMissileSmokeQuality,
  type MissileSmokeOptions,
  type MissileSmokeQuality,
  type MissileSmokeQualityName,
  type MissileSmokeSettings,
  type MissileSmokeState,
} from "./missileSmokeOptions";
import { MotorTrail, type SmokeDay } from "./MotorTrail";
import type { MissileMotorSettings } from "./propellants";
import { followMissiles } from "./smokeFrame";

// The smoke of every missile in the air, drawn as one mesh
// See docs/design/contrails.md, "What a missile's motor leaves"

/** How far apart two trails' puffs are named: a prime, far from a grid's step */
const NAMES_APART = 7_368_787;

/**
 * The smoke missiles leave: each one's trail laid along the path its motor
 * flew while it burnt, as dense as what it burns makes it, widening in the air
 * and staying there once the missile is gone.
 *
 * Add `smoke.mesh` to the scene once, and give it each missile's nozzle as it
 * leaves with `addMotor`. It needs three's `WebGPURenderer` (either backend)
 * and reads the scene's depth, so a trail stops at what is in front of it.
 * @example
 * ```tsx
 * import { MissileSmoke } from "@aeronautic/contrails";
 * import { Group, Scene } from "three";
 *
 * const scene = new Scene();
 * const missile = new Group();
 * const smoke = new MissileSmoke({ altitudeMeters: 5_000 });
 *
 * scene.add(missile, smoke.mesh);
 *
 * // As it leaves the rail, and when it hits
 * const motor = smoke.addMotor(missile, { propellant: "aluminized" });
 *
 * motor.cut();
 * ```
 */
export class MissileSmoke extends StatefulEffect<MissileSmokeState> {
  /** The mesh to put in the scene. Its `userData.missileSmoke` is this */
  readonly mesh: Mesh<BufferGeometry, MeshBasicNodeMaterial>;

  /** The uniforms the material is driven by */
  readonly uniforms: ContrailUniforms = createContrailUniforms();

  /** What stands still in the air, or null for the world itself */
  object: Object3D | null;

  /** How fast its clock runs, one being real time */
  timeScale = 1;

  /** The flight the day is read from every frame. null reads the settings */
  flight: Flight | null;

  protected _settings!: MissileSmokeSettings;
  protected readonly _backdrop: SceneBackdrop | undefined;
  protected _quality: MissileSmokeQuality;
  protected _motorsAdded = 0;

  /** @internal */
  _air!: ContrailAir;
  /** @internal */
  _look!: ContrailLook;
  /** @internal */
  _smokeSeconds!: number;
  /** @internal */
  _turbulenceSquareMetersPerCubicSecond!: number;
  /** @internal */
  _day!: SmokeDay;
  /** @internal */
  _state!: MissileSmokeState;

  /** Every trail in the air, oldest first. @internal */
  readonly _trails: MotorTrail[] = [];
  /** @internal */
  _puffs: DataArrayTexture;
  /** One trail's puffs, as `writePuffs` writes them. @internal */
  _written: Float32Array;
  /** Where the puffs are laid from, in the air's frame. @internal */
  readonly _origin = new Vector3();

  /** Whether the last frame laid any puff. @internal */
  _hasLaid = false;

  /** @internal */
  readonly _timer = new EffectTimer();
  /** How far the wind has carried the air since the clock started. @internal */
  readonly _drift = new Vector3();
  /** @internal */
  _windMetersPerSecond!: readonly [number, number, number];
  /** @internal */
  _frameNumber = -1;
  /** @internal */
  _readFrom: Flight | null = null;
  /** @internal */
  _readVersion = -1;

  constructor(options: MissileSmokeOptions = {}) {
    super();

    this.object = options.object ?? null;
    this.flight = options.flight ?? null;
    this._backdrop = options.backdrop;
    this._quality = resolveMissileSmokeQuality(options.quality);
    this._puffs = createPuffTexture(this.puffCount, 1);
    this._written = new Float32Array(this._quality.puffs * 4);
    this.readSettings(options);

    const mesh = new Mesh(
      createPuffGeometry(this.puffCount, 1),
      this.createMaterial(),
    );

    mesh.name = "MissileSmoke";
    mesh.userData.missileSmoke = this;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.matrixWorldAutoUpdate = false;
    mesh.renderOrder = EFFECT_RENDER_ORDER;
    mesh.geometry.setDrawRange(0, 0);
    mesh.onBeforeRender = (renderer, scene, camera) =>
      followMissiles(
        this,
        renderer as unknown as { info: { frame: number } },
        scene,
        camera,
      );

    this.mesh = mesh;
  }

  /** What it comes to now */
  get state(): Readonly<MissileSmokeState> {
    return this._state;
  }

  /** The settings as given, to the constructor or `setSettings` */
  get settings(): Readonly<MissileSmokeSettings> {
    return this._settings;
  }

  /** The trails in the air, oldest first */
  get trails(): readonly MotorTrail[] {
    return this._trails;
  }

  /**
   * Light a missile's motor: it smokes from its next frame until it has burnt
   * what it holds, or `cut`.
   * @param nozzle Where the smoke leaves, read every frame: the missile, or an
   *   object at its nozzle's exit
   * @param settings The motor, a short range missile's by default
   * @returns The motor's trail, to `cut` when the missile hits
   */
  addMotor(nozzle: Object3D, settings: MissileMotorSettings = {}): MotorTrail {
    const trail = new MotorTrail(
      nozzle,
      settings,
      (this._motorsAdded++ * NAMES_APART) % 2 ** 24,
    );

    this._trails.push(trail);
    this.keepWithin();
    this._count();

    return trail;
  }

  /**
   * Change the settings. It replaces them all: one left out goes back to its
   * default. To change one, spread the others:
   * `setSettings({ ...smoke.settings, exposure: 2 })`.
   * @param settings The settings
   */
  setSettings(settings: MissileSmokeSettings) {
    this.readSettings(settings);

    // What the flight gives wins again, from the next frame
    this._readVersion = -1;
  }

  /**
   * Change how finely the smoke is drawn. Rebuilds the mesh.
   * @param quality A preset's name, or the fields, over `high`
   */
  setQuality(quality?: MissileSmokeQualityName | Partial<MissileSmokeQuality>) {
    const next = resolveMissileSmokeQuality(quality);

    if (isUnchanged(this._quality, next)) return;

    this.disposeDrawing();
    this._quality = next;
    this._written = new Float32Array(next.puffs * 4);
    this._puffs = createPuffTexture(this.puffCount, 1);
    this.mesh.geometry = createPuffGeometry(this.puffCount, 1);
    this.mesh.geometry.setDrawRange(0, 0);
    this.mesh.material = this.createMaterial();

    // Laid again even if this frame is drawn already
    this._frameNumber = -1;
    this.keepWithin();
    this._workOut();
  }

  /** Put every motor out, and take all the smoke away */
  clear() {
    for (const trail of this._trails) trail.cut();

    this._trails.length = 0;
    this.mesh.geometry.setDrawRange(0, 0);
    this._count();
  }

  /** Free the GPU resources. It cannot be used afterwards */
  dispose() {
    this.mesh.removeFromParent();
    this.disposeDrawing();
  }

  /** Work the day out again, for every trail. @internal */
  _workOut() {
    const { altitudeMeters, relativeHumidity, temperatureOffsetKelvin } =
      this._air;
    const air = moistAir(
      altitudeMeters,
      relativeHumidity,
      temperatureOffsetKelvin,
    );

    this._day = {
      air,
      turbulenceSquareMetersPerCubicSecond:
        this._turbulenceSquareMetersPerCubicSecond,
      smokeSeconds: this._smokeSeconds,
      puffs: this._quality.puffs,
    };

    for (const trail of this._trails) trail._isStale = true;

    this._state = { ...this._state, air };
    this._notify();
  }

  /**
   * Count the motors and the trails, and say so when that changes.
   * @internal
   */
  _count() {
    let burning = 0;

    for (const trail of this._trails) if (trail.burning) burning++;

    const trails = this._trails.length;

    if (this._state.burning === burning && this._state.trails === trails) {
      return;
    }

    this._state = { air: this._state.air, burning, trails };
    this._notify();
  }

  protected get puffCount(): number {
    return this._quality.missiles * this._quality.puffs;
  }

  protected createMaterial(): MeshBasicNodeMaterial {
    const material = createContrailMaterial({
      uniforms: this.uniforms,
      puffs: this._puffs,
      backdrop: this._backdrop,
    });

    material.name = "MissileSmokeMaterial";

    return material;
  }

  protected disposeDrawing() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this._puffs.dispose();
  }

  /** Past the most drawn, the oldest trails go, their motors with them */
  protected keepWithin() {
    const excess = this._trails.length - Math.max(this._quality.missiles, 1);

    for (const trail of this._trails.splice(0, Math.max(excess, 0))) {
      trail.cut();
    }
  }

  protected readSettings(settings: MissileSmokeSettings) {
    const defaults = defaultMissileSmokeSettings();
    const all = takeSettings(defaults, settings);

    this._settings = pickSettings(defaults, settings);
    this._air = takeSettings(defaultContrailAir(), all);
    this._look = all;
    this._turbulenceSquareMetersPerCubicSecond =
      all.turbulenceSquareMetersPerCubicSecond;
    this._smokeSeconds = Math.max(all.smokeSeconds, 0.1);
    this._windMetersPerSecond = all.windMetersPerSecond;
    this.timeScale = all.timeScale;
    this._state ??= { air: moistAir(0, 0), burning: 0, trails: 0 };
    writeLook(this);
    this._workOut();
  }
}
