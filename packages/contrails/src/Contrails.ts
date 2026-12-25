import {
  isUnchanged,
  pickSettings,
  EFFECT_RENDER_ORDER,
  EffectTimer,
  StatefulEffect,
  takeSettings,
  type SceneBackdrop,
  type Flight,
  type MoistAir,
  canonicalFrame,
} from "@aeronautic/core";
import {
  type Object3D,
  Mesh,
  type BufferGeometry,
  Matrix4,
  type DataArrayTexture,
} from "three";
import type { MeshBasicNodeMaterial } from "three/webgpu";
import { trailAges } from "./trailAges";
import { TrailHistory, type TrailFlight } from "./history";
import { type LaidTrails, createLaidTrails } from "./laidTrails";
import {
  type ContrailUniforms,
  createContrailUniforms,
} from "./contrailUniforms";
import { createPuffTexture, createPuffGeometry } from "./puffGeometry";
import { createContrailMaterial } from "./material";
import type { Emission } from "./plume";
import { work, workOut } from "./plumeState";
import { WidthTable } from "./WidthTable";
import { follow } from "./follow";
import { writeLook } from "./look";
import {
  defaultContrailsSettings,
  type ContrailsFrame,
  type ContrailsOptions,
  type ContrailsSettings,
  type ContrailsState,
} from "./contrailsOptions";
import type { PuffLevel } from "./puffs";
import { layTrails } from "./trailLaying";
import {
  type ContrailAirframe,
  type ContrailEngine,
  type ContrailFlight,
  type ContrailAir,
  type ContrailLook,
  type ContrailFuelName,
  type ContrailFuel,
  type ContrailQualityName,
  type ContrailQuality,
  CONTRAIL_FUEL,
  defaultContrailAirframe,
  defaultContrailFlight,
  defaultContrailAir,
  defaultContrailLook,
  resolveContrailQuality,
} from "./types";

// One aircraft's contrails, drawn as one mesh in the scene
// See docs/design/contrails.md

/**
 * A fuel by name, or as given.
 * @param fuel The name or the numbers
 * @returns The numbers
 */
const resolveFuel = (fuel?: ContrailFuelName | ContrailFuel): ContrailFuel =>
  typeof fuel === "string"
    ? CONTRAIL_FUEL[fuel]
    : (fuel ?? CONTRAIL_FUEL.kerosene);

const lengthOf = (settings: ContrailsSettings): number =>
  Math.max(
    settings.lengthSeconds ?? defaultContrailsSettings().lengthSeconds,
    0.1,
  );

/**
 * One aircraft's contrails: a trail from each engine, formed where its
 * exhaust cools past water saturation, frozen, carried down by the wake and
 * spread by the air it mixes with, lasting seconds or hours by the humidity.
 *
 * Add `contrails.mesh` to the scene, or let the React component do it. It
 * needs three's `WebGPURenderer` (either backend) and reads the scene's
 * depth, so a trail stops at what is in front of it.
 * @example
 * ```tsx
 * import { Contrails } from "@aeronautic/contrails";
 * import { Scene, Group } from "three";
 *
 * const scene = new Scene();
 * const jet = new Group();
 * const contrails = new Contrails({ altitudeMeters: 11_000 });
 *
 * contrails.object = jet;
 * scene.add(jet, contrails.mesh);
 * ```
 */
export class Contrails extends StatefulEffect<ContrailsState> {
  /** The mesh to put in the scene. Its `userData.contrails` is this */
  readonly mesh: Mesh<BufferGeometry, MeshBasicNodeMaterial>;

  /** The uniforms the material is driven by */
  readonly uniforms: ContrailUniforms;

  /** What it follows */
  object: Object3D | null;

  /** How fast its clock runs, one being real time */
  timeScale = 1;

  /** The flight read every frame. null flies only the settings */
  flight: Flight | null;

  protected _settings!: ContrailsSettings;
  /** @internal */
  _airframe!: ContrailAirframe;
  /** @internal */
  _flight!: ContrailFlight;
  /** @internal */
  _air!: ContrailAir;
  /** @internal */
  _look!: ContrailLook;
  /** @internal */
  _fuel!: ContrailFuel;
  /** @internal */
  _lengthSeconds!: number;
  /** @internal */
  _quality: ContrailQuality;

  /** @internal */
  readonly _frame = new Matrix4();
  protected _frameOptions: ContrailsFrame = {};
  protected readonly _backdrop: SceneBackdrop | undefined;

  /** @internal */
  _puffs: DataArrayTexture;

  /** Each puff's age, name and seconds, as `writePuffs` writes them. @internal */
  _written = new Float32Array(0);
  protected _enginesBuilt = 0;

  /** @internal */
  readonly _history = new TrailHistory();
  /** @internal */
  _ages: Float64Array;

  // Each puff's age, and where it is laid on each engine's trail
  /** @internal */
  _puffAges = new Float64Array(0);
  /** @internal */
  _laid: LaidTrails = createLaidTrails(0, 0);
  /** @internal */
  _enginePositions: [number, number, number][] = [];

  // The grids the puffs are on, which with the plume at the ages below only
  // change with the physics: worked out again when that is, not every frame
  /** @internal */
  _levels: PuffLevel[] = [];
  /** @internal */
  _plumeStale = true;

  // The plume at each of the ages, for this flight's fuel per metre
  /** @internal */
  _sigma: Float64Array;
  /** @internal */
  _extinction: Float64Array;
  /** @internal */
  _emission: Emission = {
    fuelPerMeterKilograms: 0,
    efficiency: 0,
    formation: { dilution: Infinity, freezeDilution: Infinity },
  };
  /** @internal */
  _plumeAir: MoistAir | null = null;
  /** @internal */
  _startSeconds = Infinity;
  /** @internal */
  readonly _widths = new WidthTable();

  /** @internal */
  _state: ContrailsState;
  /** @internal */
  _trailFlight: TrailFlight;

  /** @internal */
  _frameNumber = -1;
  /** @internal */
  readonly _timer = new EffectTimer();

  /** @internal */
  _readFrom: Flight | null = null;
  /** @internal */
  _readVersion = -1;

  constructor(options: ContrailsOptions = {}) {
    super();

    this.readSettings(options, [
      ...(options.engines ?? defaultContrailAirframe().engines),
    ]);
    this._quality = resolveContrailQuality(options.quality);

    this.object = options.object ?? null;
    this.flight = options.flight ?? null;
    this._backdrop = options.backdrop;

    this.uniforms = createContrailUniforms();

    this._ages = trailAges(this._quality.points, this._lengthSeconds);
    this._sigma = new Float64Array(this._ages.length);
    this._extinction = new Float64Array(this._ages.length);
    this._puffs = createPuffTexture(this._quality.puffs, 1);

    const mesh = new Mesh(
      createPuffGeometry(this._quality.puffs, 0),
      createContrailMaterial({
        uniforms: this.uniforms,
        puffs: this._puffs,
        backdrop: this._backdrop,
      }),
    );

    mesh.name = "Contrails";
    mesh.userData.contrails = this;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.matrixWorldAutoUpdate = false;
    mesh.renderOrder = EFFECT_RENDER_ORDER;

    mesh.onBeforeRender = (renderer, scene, camera) =>
      follow(
        this,
        renderer as unknown as { info: { frame: number } },
        scene,
        camera,
      );

    this.mesh = mesh;

    this.setFrame(options.frame ?? {});
    writeLook(this);

    const worked = workOut(this);

    this._state = worked.state;
    this._trailFlight = worked.flight;
    this.rebuild();
  }

  /** Everything the trails are drawn from */
  get state(): Readonly<ContrailsState> {
    return this._state;
  }

  /** The settings as given, to the constructor or `setSettings` */
  get settings(): Readonly<ContrailsSettings> {
    return this._settings;
  }

  /** Where its engines' exhausts leave */
  get engines(): readonly ContrailEngine[] {
    return this._airframe.engines;
  }

  /**
   * Change the settings. It replaces them all: one left out goes back to its
   * default. To change one, spread the others:
   * `setSettings({ ...contrails.settings, exposure: 2 })`.
   * @param settings The settings
   */
  setSettings(settings: ContrailsSettings) {
    const lastLengthSeconds = this._lengthSeconds;

    this.readSettings(settings, this._airframe.engines);

    // What the flight gives wins again, from the next frame
    this._readVersion = -1;

    writeLook(this);

    if (this._lengthSeconds !== lastLengthSeconds) this.rebuild();
    else work(this);
  }

  /**
   * Add an engine. It makes the trails' textures again, so not every frame.
   * @param engine Where its exhaust leaves: a position in the aircraft's
   *   frame, or an object to follow
   * @returns How to take it off
   */
  addEngine(engine: ContrailEngine): () => void {
    this.setEngines([...this._airframe.engines, engine]);

    return () =>
      this.setEngines(
        this._airframe.engines.filter((other) => other !== engine),
      );
  }

  /**
   * Change how finely the trails are drawn. Rebuilds the mesh.
   * @param quality A preset's name, or the fields, over `high`
   */
  setQuality(quality?: ContrailQualityName | Partial<ContrailQuality>) {
    const next = resolveContrailQuality(quality);

    if (isUnchanged(this._quality, next)) return;

    this._quality = next;
    this.rebuild();
  }

  /**
   * Move the airframe's frame on what it follows.
   * @param frame Its origin, and which ways are forward and up
   */
  setFrame(frame: ContrailsFrame) {
    this._frameOptions = frame;
    this._frame.copy(canonicalFrame(frame));
  }

  /** The airframe's frame on what it follows, as last set */
  get frameOptions(): Readonly<ContrailsFrame> {
    return this._frameOptions;
  }

  /** Forget the path flown: the trails start again from the engines */
  reset() {
    this._history.reset();
  }

  /** Free the GPU resources. It cannot be used afterwards */
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this._puffs.dispose();
  }

  protected readSettings(
    settings: ContrailsSettings,
    engines: readonly ContrailEngine[],
  ) {
    this._settings = pickSettings(defaultContrailsSettings(), settings);
    this._airframe = {
      ...takeSettings(defaultContrailAirframe(), settings),
      engines,
    };
    this._flight = takeSettings(defaultContrailFlight(), settings);
    this._air = takeSettings(defaultContrailAir(), settings);
    this._look = takeSettings(defaultContrailLook(), settings);
    this._fuel = resolveFuel(settings.fuel);
    this._lengthSeconds = lengthOf(settings);
    this.timeScale = settings.timeScale ?? 1;
  }

  protected setEngines(engines: readonly ContrailEngine[]) {
    this._airframe = { ...this._airframe, engines };
    this.rebuild();
  }

  /** Make the mesh and the texture again, for the engines and the quality */
  protected rebuild() {
    const engines = this._airframe.engines.length;

    this._ages = trailAges(this._quality.points, this._lengthSeconds);
    this._sigma = new Float64Array(this._ages.length);
    this._extinction = new Float64Array(this._ages.length);
    this._puffAges = new Float64Array(this._quality.puffs);
    this._written = new Float32Array(this._quality.puffs * 4);
    this._laid = createLaidTrails(engines, this._quality.puffs);
    this._enginePositions = Array.from({ length: engines }, () => [0, 0, 0]);

    const previousPuffs = this._puffs;
    const previousMaterial = this.mesh.material;
    const previousGeometry = this.mesh.geometry;

    this._puffs = createPuffTexture(this._quality.puffs, engines);
    this.mesh.geometry = createPuffGeometry(this._quality.puffs, engines);
    this.mesh.material = createContrailMaterial({
      uniforms: this.uniforms,
      puffs: this._puffs,
      backdrop: this._backdrop,
    });

    this._enginesBuilt = engines;

    previousPuffs.dispose();
    previousMaterial.dispose();
    previousGeometry.dispose();

    work(this);
    layTrails(this);
  }
}
