import {
  isUnchanged,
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
import type {
  ContrailsFrame,
  ContrailsOptions,
  ContrailsState,
} from "./contrailsOptions";
import type { PuffLevel } from "./puffs";
import { layTrails } from "./trailLaying";
import {
  type ContrailAirframe,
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

// Seconds of trail drawn by default: a minute, fifteen kilometres at cruise.
// A persistent contrail lasts hours; past a minute it is a cirrus, and wider
// than a scene's far plane cares for
const DEFAULT_LENGTH_SECONDS = 60;

/**
 * A fuel by name, or as given.
 * @param fuel The name or the numbers
 * @returns The numbers
 */
const resolveFuel = (fuel?: ContrailFuelName | ContrailFuel): ContrailFuel =>
  typeof fuel === "string"
    ? CONTRAIL_FUEL[fuel]
    : (fuel ?? CONTRAIL_FUEL.kerosene);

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
 * const contrails = new Contrails({ air: { altitudeMeters: 11_000 } });
 *
 * contrails.object = jet;
 * scene.add(jet, contrails.mesh);
 * ```
 */
export class Contrails {
  /** The mesh to put in the scene. Its `userData.contrails` is this */
  readonly mesh: Mesh<BufferGeometry, MeshBasicNodeMaterial>;

  /** The uniforms the material is driven by */
  readonly uniforms: ContrailUniforms;

  /** What it follows */
  object: Object3D | null;

  /** How fast its clock runs, one being real time */
  timeScale = 1;

  /** A shared flight, read every frame. null flies only what is written */
  source: Flight | null;

  /** @internal */
  _airframe: ContrailAirframe;
  /** @internal */
  _flight: ContrailFlight;
  /** @internal */
  _air: ContrailAir;
  /** @internal */
  _look: ContrailLook;
  /** @internal */
  _fuel: ContrailFuel;
  /** @internal */
  _lengthSeconds: number;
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
  _lastMilliseconds = -1;

  /** @internal */
  _readFrom: Flight | null = null;
  /** @internal */
  _readVersion = -1;

  constructor(options: ContrailsOptions = {}) {
    this._airframe = { ...defaultContrailAirframe(), ...options.airframe };
    this._flight = { ...defaultContrailFlight(), ...options.flight };
    this._air = { ...defaultContrailAir(), ...options.air };
    this._look = { ...defaultContrailLook(), ...options.look };
    this._fuel = resolveFuel(options.fuel);
    this._lengthSeconds = Math.max(
      options.lengthSeconds ?? DEFAULT_LENGTH_SECONDS,
      0.1,
    );
    this._quality = resolveContrailQuality(options.quality);

    this.object = options.object ?? null;
    this.source = options.source ?? null;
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
    mesh.renderOrder = 1;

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

  get airframe(): Readonly<ContrailAirframe> {
    return this._airframe;
  }

  get flight(): Readonly<ContrailFlight> {
    return this._flight;
  }

  get air(): Readonly<ContrailAir> {
    return this._air;
  }

  get look(): Readonly<ContrailLook> {
    return this._look;
  }

  get fuel(): Readonly<ContrailFuel> {
    return this._fuel;
  }

  /** How many seconds of trail are drawn */
  get lengthSeconds(): number {
    return this._lengthSeconds;
  }

  /**
   * Change some of the flight and keep the rest. Cheap enough for every frame.
   * @param flight What to change
   */
  updateFlight(flight: Partial<ContrailFlight>) {
    if (isUnchanged(this._flight, flight)) return;

    this._flight = { ...this._flight, ...flight };
    work(this);
  }

  /**
   * Change some of the day and keep the rest.
   * @param air What to change
   */
  updateAir(air: Partial<ContrailAir>) {
    if (isUnchanged(this._air, air)) return;

    this._air = { ...this._air, ...air };
    work(this);
  }

  /**
   * Change some of the airframe and keep the rest. A different number of
   * engines rebuilds the mesh.
   * @param airframe What to change
   */
  updateAirframe(airframe: Partial<ContrailAirframe>) {
    if (isUnchanged(this._airframe, airframe)) return;

    this._airframe = { ...this._airframe, ...airframe };
    work(this);

    if (this._airframe.engines.length !== this._enginesBuilt) {
      this.rebuild();
    }
  }

  /**
   * Change the fuel.
   * @param fuel A name, or the numbers
   */
  setFuel(fuel: ContrailFuelName | ContrailFuel) {
    const next = resolveFuel(fuel);

    if (isUnchanged(this._fuel, next)) return;

    this._fuel = { ...next };
    work(this);
  }

  /**
   * Change some of the look and keep the rest.
   * @param look What to change
   */
  updateLook(look: Partial<ContrailLook>) {
    if (isUnchanged(this._look, look)) return;

    this._look = { ...this._look, ...look };
    writeLook(this);
  }

  /**
   * Change how many seconds of trail are drawn.
   * @param lengthSeconds Seconds
   */
  setLength(lengthSeconds: number) {
    const next = Math.max(lengthSeconds, 0.1);

    if (next === this._lengthSeconds) return;

    this._lengthSeconds = next;
    this.rebuild();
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
