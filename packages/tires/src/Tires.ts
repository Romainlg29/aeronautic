import {
  createQuadGeometry,
  DepthSort,
  EFFECT_RENDER_ORDER,
  EffectTimer,
  isUnchanged,
  moistAir,
  pickSettings,
  StatefulEffect,
  takeSettings,
  type Flight,
} from "@aeronautic/core";
import {
  Group,
  Mesh,
  Plane,
  Vector3,
  type InstancedBufferGeometry,
  type PerspectiveCamera,
} from "three";
import type { MeshBasicNodeMaterial, WebGPURenderer } from "three/webgpu";
import { PuffPool } from "./PuffPool";
import { TireTrack } from "./TireTrack";
import { layPuffs } from "./layPuffs";
import {
  createPuffMaterial,
  createSunUniform,
  PUFF_ATTRIBUTES,
} from "./puffMaterial";
import { tick } from "./tick";
import {
  defaultTires,
  defaultTiresSettings,
  type TiresOptions,
  type TiresSettings,
  type TiresState,
} from "./tiresOptions";
import {
  defaultTireAir,
  defaultTireLook,
  defaultTireRunway,
  resolveTireQuality,
  type Tire,
  type TireAir,
  type TireLook,
  type TireQuality,
  type TireQualityName,
  type TireRunway,
} from "./types";

/** Tire smoke is a sea-level affair: the humidity hardly moves the density */
const HUMIDITY = 0.6;

/**
 * One aircraft's tires: the smoke as the runway spins them up, and the water
 * they throw on a wet one.
 *
 * Add `tires.group` to the aircraft's model and move the aircraft: a tire
 * touches down as it reaches the ground, `groundY`. It needs three's `WebGPURenderer`,
 * either backend.
 * @example
 * ```tsx
 * import { Tires } from "@aeronautic/tires";
 * import { Group, Scene } from "three";
 *
 * const scene = new Scene();
 * const jet = new Group();
 * const tires = new Tires({
 *   tires: [{ at: [-1.4, -1.8, 2.5] }, { at: [1.4, -1.8, 2.5] }],
 *   waterDepthMeters: 0.003,
 * });
 *
 * jet.add(tires.group);
 * scene.add(jet);
 * ```
 */
export class Tires extends StatefulEffect<TiresState> {
  /** Goes in the aircraft: the tires' positions are in its frame */
  readonly group: Group;

  /** The smoke and the spray. Its `userData.tires` is this */
  readonly mesh: Mesh<InstancedBufferGeometry, MeshBasicNodeMaterial>;

  /** How fast its clock runs, one being real time, over `effectClock`'s */
  timeScale = 1;

  /** The flight the air is read from. null reads the settings */
  flight: Flight | null;

  protected _settings!: TiresSettings;
  protected _state: TiresState = {
    tiresOnGround: 0,
    touchdowns: 0,
    isHydroplaning: false,
  };

  /** @internal */
  _tracks: TireTrack[];
  /** @internal */
  _runway!: TireRunway;
  /** @internal */
  _air!: TireAir;
  /** @internal */
  _look!: TireLook;
  /** @internal */
  _quality: TireQuality;

  /** @internal */
  _puffs: PuffPool;
  /** @internal */
  _order: DepthSort;
  /** @internal */
  _attributes: Float32Array[] = [];
  /** @internal */
  readonly _sunView = createSunUniform();

  /** How far the wind has gone since the clock started. @internal */
  readonly _drift = new Vector3();
  /** @internal */
  _densityKilogramsPerCubicMeter = 1.225;
  protected _airFrom = Number.NaN;

  /** The runway, from `ground` or `groundY`. @internal */
  readonly _ground = new Plane(new Vector3(0, 1, 0), 0);
  /** @internal */
  readonly _timer = new EffectTimer();
  /** @internal */
  _frameNumber = -1;

  constructor(options: TiresOptions = {}) {
    super();
    this.readSettings(options);
    this._quality = resolveTireQuality(options.quality);
    this._puffs = new PuffPool(this._quality.puffs);
    this._order = new DepthSort(this._puffs.capacity);
    this._tracks = (options.tires ?? defaultTires()).map(
      (tire) => new TireTrack(tire),
    );
    this.flight = options.flight ?? null;

    this.group = new Group();
    this.group.name = "Tires";
    this.group.userData.tires = this;

    this.mesh = new Mesh(
      createQuadGeometry("puff", this._puffs.capacity, PUFF_ATTRIBUTES),
      createPuffMaterial(this._sunView, options.backdrop),
    );
    this.mesh.name = "TirePuffs";
    this.mesh.userData.tires = this;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = EFFECT_RENDER_ORDER;
    this.mesh.onBeforeRender = (renderer, scene, camera) => {
      tick(this, (renderer as unknown as WebGPURenderer).info.frame);
      layPuffs(this, scene, camera as PerspectiveCamera);
    };
    this.group.add(this.mesh);
    this.readAttributes();
  }

  /** The settings as given, to the constructor or `setSettings` */
  get settings(): Readonly<TiresSettings> {
    return this._settings;
  }

  get state(): Readonly<TiresState> {
    return this._state;
  }

  /** The tires it follows */
  get tires(): readonly Tire[] {
    return this._tracks.map((track) => track.tire);
  }

  get quality(): Readonly<TireQuality> {
    return this._quality;
  }

  /**
   * Change the settings. It replaces them all: one left out goes back to its
   * default. To change one, spread the others:
   * `setSettings({ ...tires.settings, waterDepthMeters: 0.003 })`.
   * @param settings The settings
   */
  setSettings(settings: TiresSettings) {
    this.readSettings(settings);
  }

  /**
   * Add a tire.
   * @param tire Where it is, and its size. It is read every frame
   * @returns How to take it off
   */
  addTire(tire: Tire): () => void {
    const track = new TireTrack(tire);

    this._tracks = [...this._tracks, track];

    return () => {
      this._tracks = this._tracks.filter((other) => other !== track);
    };
  }

  /**
   * Change how finely the puffs are drawn. Those in the air go.
   * @param quality A preset's name, or the fields, over `high`
   */
  setQuality(quality?: TireQualityName | Partial<TireQuality>) {
    const next = resolveTireQuality(quality);

    if (isUnchanged(this._quality, next)) return;

    this._quality = next;
    this._puffs = new PuffPool(next.puffs);
    this._order = new DepthSort(this._puffs.capacity);
    this.mesh.geometry.dispose();
    this.mesh.geometry = createQuadGeometry(
      "puff",
      this._puffs.capacity,
      PUFF_ATTRIBUTES,
    );
    this.readAttributes();
  }

  /**
   * Clear the smoke and the spray, and look at the tires afresh: call it after
   * moving the aircraft somewhere else.
   */
  clear() {
    this._puffs.clear();
    this._drift.set(0, 0, 0);

    for (const track of this._tracks) track.reset();
  }

  /** Free the GPU resources. It cannot be used afterwards */
  dispose() {
    this.group.removeFromParent();

    // Out of a volume pass's scene too, if it was put there
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }

  /**
   * The air's density, worked out again when the altitude has changed.
   * @hot
   * @internal
   */
  _readAir() {
    const values = this.flight?.values;

    if (values) {
      this._densityKilogramsPerCubicMeter =
        values.densityKilogramsPerCubicMeter;
      this._airFrom = Number.NaN;

      return;
    }

    if (this._airFrom === this._air.altitudeMeters) return;

    this._airFrom = this._air.altitudeMeters;
    this._densityKilogramsPerCubicMeter = moistAir(
      this._airFrom,
      HUMIDITY,
    ).densityKilogramsPerCubicMeter;
  }

  /**
   * Say what the tires are doing, when it is not what was last said.
   * @internal
   */
  _report(tiresOnGround: number, touchdowns: number, isHydroplaning: boolean) {
    const state = this._state;

    if (
      touchdowns === 0 &&
      state.tiresOnGround === tiresOnGround &&
      state.isHydroplaning === isHydroplaning
    ) {
      return;
    }

    this._state = {
      tiresOnGround,
      touchdowns: state.touchdowns + touchdowns,
      isHydroplaning,
    };
    this._notify();
  }

  protected readAttributes() {
    this._attributes = PUFF_ATTRIBUTES.map(
      (name) => this.mesh.geometry.getAttribute(name).array as Float32Array,
    );
  }

  protected readSettings(settings: TiresSettings) {
    this._settings = pickSettings(defaultTiresSettings(), settings);
    this._runway = takeSettings(defaultTireRunway(), settings);
    this._air = takeSettings(defaultTireAir(), settings);
    this._look = takeSettings(defaultTireLook(), settings);
    this.timeScale = settings.timeScale ?? 1;
  }
}
