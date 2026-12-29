import {
  isUnchanged,
  pickSettings,
  EffectTimer,
  StatefulEffect,
  takeSettings,
  type SceneBackdrop,
  type Flight,
  type CaptureOptions,
  captureViews,
  canonicalFrame,
} from "@aeronautic/core";
import {
  type Object3D,
  Matrix4,
  Quaternion,
  Mesh,
  BoxGeometry,
  type DataTexture,
} from "three";
import type { MeshBasicNodeMaterial } from "three/webgpu";
import {
  type MeasuredAirframe,
  measureAirframe,
  captureAirframeAsync,
} from "./measure";
import type { SolvedLift } from "./solved/liftSpread";
import type { SolvedLoading } from "./solved/SolvedLoading";
import { TrailHistory } from "./trails";
import { type VaporTubes } from "./tubes";
import {
  type VaporAirframe,
  type VaporFlight,
  type VaporAir,
  type VaporLook,
  type VaporEffects,
  type VaporQualityName,
  type VaporQuality,
  defaultVaporAirframe,
  defaultVaporFlight,
  defaultVaporAir,
  defaultVaporLook,
  defaultVaporEffects,
  resolveVaporQuality,
} from "./types";
import { type VaporState } from "./vaporTypes";
import { type VaporUniforms, createVaporUniforms } from "./vaporUniforms";
import {
  createVaporTable,
  createShapeTexture,
  createTrailTexture,
} from "./vaporTextures";
import { createVaporMaterial } from "./vaporMaterial";
import { type WingShape } from "./wingShape";

import {
  defaultWingVaporSettings,
  type WingVaporFrame,
  type WingVaporOptions,
  type WingVaporSettings,
} from "./wingVaporOptions";
import { follow, readFlight } from "./follow";
import { refresh, writeLook } from "./refresh";

let seeds = 0;

/**
 * One aircraft's wing vapour: tip and leading-edge vortices, the sheet over
 * the wing, and the vapour cone.
 *
 * Add `vapor.mesh` to the scene, or let the React component do it. It needs
 * three's `WebGPURenderer` (either backend) and reads the scene's depth, so
 * the vapour stops at the wing it sits on.
 * @example
 * ```tsx
 * import { WingVapor } from "@aeronautic/wing-vapor";
 * import { Scene, Group } from "three";
 *
 * const scene = new Scene();
 * const jet = new Group();
 * const vapor = new WingVapor({
 *   angleOfAttackRadians: 0.3,
 *   relativeHumidity: 0.8,
 * });
 *
 * jet.add(vapor.mesh);
 * scene.add(jet);
 * ```
 */
export class WingVapor extends StatefulEffect<VaporState> {
  /**
   * The mesh to put in the scene. Its `userData.wingVapor` is this, for finding
   * every one in a scene
   */
  readonly mesh: Mesh<BoxGeometry, MeshBasicNodeMaterial>;

  /** The uniforms the material is driven by */
  readonly uniforms: VaporUniforms;

  /** What it follows */
  object: Object3D | null;

  /** How fast the moisture's clock runs, one being real time */
  timeScale = 1;

  /**
   * The flight read every frame: its airspeed, its angles and its day win over
   * the settings. null flies only those
   */
  flight: Flight | null;

  protected _settings!: WingVaporSettings;

  /** @internal */
  _airframe!: VaporAirframe;
  /** @internal */
  _flight!: VaporFlight;
  /** @internal */
  _air!: VaporAir;
  /** @internal */
  _look!: VaporLook;
  /** @internal */
  _effects: VaporEffects;

  /** What each ray is tested against before it is marched */
  /** @internal */
  _tubes: VaporTubes = { positive: [], negative: [], rest: [] };

  /** @internal */
  readonly _frame = new Matrix4();
  /** @internal */
  _frameOptions: WingVaporFrame = {};
  /** @internal */
  readonly _table: DataTexture;
  /** @internal */
  readonly _shapeTexture: DataTexture;
  /** @internal */
  readonly _trailTexture: DataTexture;

  // The aircraft's path through the air, for the trails to follow
  /** @internal */
  readonly _history = new TrailHistory();
  /** @internal */
  _state: VaporState;
  /** @internal */
  _tableKey = "";

  /** @internal */
  _capture: MeasuredAirframe | null;

  /** @internal */
  _lift: SolvedLift | null;

  /** Where that lift is along the wing, if it says. @internal */
  _solved: SolvedLoading | null = null;

  /** Which of its changes the shape's texture has. @internal */
  _writtenVersion = -1;

  // The wing being drawn, as a table

  /** @internal */
  _shape: WingShape | null = null;

  /** @internal */
  _frameNumber = -1;

  /** @internal */
  readonly _backdrop: SceneBackdrop | undefined;

  // The source last read, and at which of its writes
  /** @internal */
  _readFrom: Flight | null = null;
  /** @internal */
  _readVersion = -1;

  // The attitude last frame, and the roll rate measured from it
  /** @internal */
  readonly _attitude = new Quaternion();
  /** @internal */
  _attitudeSet = false;
  /** @internal */
  _rollRate = 0;
  /** @internal */
  readonly _timer = new EffectTimer();

  constructor(options: WingVaporOptions = {}) {
    super();
    this._capture = options.capture ?? null;
    this._lift = options.lift ?? null;
    this.readSettings(options);
    this._effects = takeSettings(defaultVaporEffects(), options);

    this.object = options.object ?? null;
    this.flight = options.flight ?? null;

    this.uniforms = createVaporUniforms();
    this.uniforms.seed.value = (seeds++ * 7.31) % 100;
    this.setQuality(options.quality);

    this._table = createVaporTable();
    this._shapeTexture = createShapeTexture();
    this._trailTexture = createTrailTexture();
    this._backdrop = options.backdrop;

    const mesh = new Mesh(new BoxGeometry(1, 1, 1), this.createMaterial());

    mesh.name = "WingVapor";
    mesh.userData.wingVapor = this;
    mesh.frustumCulled = false;

    // Placed in world space by hand, whatever it is parented to
    mesh.matrixAutoUpdate = false;
    mesh.matrixWorldAutoUpdate = false;

    // Drawn with the transparent things, after the opaque scene it reads
    mesh.renderOrder = 1;

    mesh.onBeforeRender = (renderer, scene, camera) => {
      follow(
        this,
        renderer as unknown as { info: { frame: number } },
        scene,
        camera,
      );
    };

    this.mesh = mesh;

    this.setFrame(options.frame ?? {});
    writeLook(this);
    this._state = refresh(this);
  }

  /** Everything the vapour is drawn from: the air, the lift, the field */
  get state(): Readonly<VaporState> {
    return this._state;
  }

  /** The settings as given, to the constructor or `setSettings` */
  get settings(): Readonly<WingVaporSettings> {
    return this._settings;
  }

  /** The wing it flies: what the settings give, over what was measured */
  get airframe(): Readonly<VaporAirframe> {
    return this._airframe;
  }

  /** Which phenomena it draws */
  get phenomena(): Readonly<VaporEffects> {
    return this._effects;
  }

  /**
   * Change the settings. It replaces them all: one left out goes back to its
   * default, or to what was measured. To change one, spread the others:
   * `setSettings({ ...vapor.settings, exposure: 2 })`.
   * @param settings The settings
   */
  setSettings(settings: WingVaporSettings) {
    this.readSettings(settings);

    // What the flight gives wins again
    this._readVersion = -1;
    readFlight(this);

    writeLook(this);
    this.refresh();
  }

  /** The wing being drawn, as a table */
  get shape(): Readonly<WingShape> {
    return this._state.shape;
  }

  /**
   * Measure a model from six depth views and fly that: its wing station by
   * station, and its planform and body fitted into the airframe. What cannot
   * be seen, the mass and how sharp the leading edge is, is kept.
   *
   * Tens of milliseconds for a few hundred thousand triangles. Hide the
   * landing gear and the stores first, or leave them out with `filter`.
   * @param object The model
   * @param options Which meshes to keep and the resolution; the frame is
   *   this vapour's own unless given
   * @returns What was measured
   */
  capture(object: Object3D, options: CaptureOptions = {}): MeasuredAirframe {
    const measured = measureAirframe(
      captureViews(object, { ...this._frameOptions, ...options }),
    );

    this.setCapture(measured);

    return measured;
  }

  /**
   * `capture`, a few milliseconds a frame, so a big model doesn't drop one.
   * Until it is done the vapour flies the shape it had. Nothing is applied
   * if the signal aborts first.
   * @param object The model
   * @param options As for `capture`, plus how long each slice may run and a
   *   signal to give up on
   * @returns What was measured
   */
  async captureAsync(
    object: Object3D,
    options: CaptureOptions & {
      budgetMilliseconds?: number;
      signal?: AbortSignal;
    } = {},
  ): Promise<MeasuredAirframe> {
    const measured = await captureAirframeAsync(object, {
      ...this._frameOptions,
      ...options,
    });

    options.signal?.throwIfAborted();
    this.setCapture(measured);

    return measured;
  }

  /**
   * Fly a measured airframe: from a capture, or baked ahead of time and read
   * back with `deserializeCapture`. The settings win over what it measured.
   * @param capture The fitted dials and the wing's table, or null for the
   *   settings' own trapezoid
   */
  setCapture(capture: MeasuredAirframe | null) {
    this._capture = capture;
    this._shape = null;
    this.readSettings(this._settings);
    this._readVersion = -1;
    this.refresh();
  }

  /**
   * Lift what was captured ahead of time, rather than what the fitted wing
   * would: how strong every vortex is, and the sheet over the wing. A file that
   * also says where the lift is moves them there, the elevons' lift included.
   * @param lift From `capturedLift` in `@aeronautic/flight-model`, or null for
   *   the fitted wing's
   */
  setLift(lift: SolvedLift | null) {
    this._lift = lift;
    this._shape = null;
    this.refresh();
  }

  /**
   * Change what a frame may spend. Live, nothing rebuilds.
   * @param quality A preset's name, or the fields, over `high`
   */
  setQuality(quality?: VaporQualityName | Partial<VaporQuality>) {
    this.uniforms.maxSteps.value = resolveVaporQuality(quality).maxSteps;
  }

  /**
   * Draw a phenomenon, or stop. Rebuilds the material.
   * @param phenomenon Which
   * @param isDrawn Whether to draw it
   */
  setPhenomenon(phenomenon: keyof VaporEffects, isDrawn: boolean) {
    if (this._effects[phenomenon] === isDrawn) return;

    this._effects = { ...this._effects, [phenomenon]: isDrawn };

    const previous = this.mesh.material;

    this.mesh.material = this.createMaterial();
    previous.dispose();
  }

  /**
   * Move the airframe's frame on what it follows.
   * @param frame Its origin, and which ways are forward and up
   */
  setFrame(frame: WingVaporFrame) {
    this._frameOptions = frame;
    this._frame.copy(canonicalFrame(frame));
  }

  /** The airframe's frame on what it follows, as last set */
  get frameOptions(): Readonly<WingVaporFrame> {
    return this._frameOptions;
  }

  /** Free the GPU resources. It cannot be used afterwards */
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this._table.dispose();
    this._shapeTexture.dispose();
    this._trailTexture.dispose();
  }

  protected readSettings(settings: WingVaporSettings) {
    const last = this._airframe as VaporAirframe | undefined;
    const { sideslipRadians = 0, rollRateRadiansPerSecond } = settings;

    this._settings = pickSettings(defaultWingVaporSettings(), settings);
    this._airframe = takeSettings(
      { ...defaultVaporAirframe(), ...this._capture?.airframe },
      settings,
    );

    // The settings' signs are the flight's, right positive; the vapour's own
    // are +z's, the left
    this._flight = {
      ...takeSettings(defaultVaporFlight(), settings),
      sideslipRadians: 0 - sideslipRadians,
      rollRateRadiansPerSecond:
        rollRateRadiansPerSecond === undefined
          ? undefined
          : -rollRateRadiansPerSecond,
    };
    this._air = takeSettings(defaultVaporAir(), settings);
    this._look = takeSettings(defaultVaporLook(), settings);
    this.timeScale = settings.timeScale ?? 1;

    // The wing's lattice is not free: only for another wing
    if (last && !isUnchanged(last, this._airframe)) this._shape = null;
  }

  protected refresh() {
    this._state = refresh(this);
    this._notify();
  }

  protected createMaterial(): MeshBasicNodeMaterial {
    return createVaporMaterial({
      uniforms: this.uniforms,
      table: this._table,
      shape: this._shapeTexture,
      trails: this._trailTexture,
      effects: this._effects,
      backdrop: this._backdrop,
    });
  }
}
