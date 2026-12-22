import {
  isUnchanged,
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

import type { WingVaporFrame, WingVaporOptions } from "./wingVaporOptions";
import { follow } from "./follow";
import { refresh, writeLook } from "./refresh";

export type { WingVaporFrame, WingVaporOptions } from "./wingVaporOptions";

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
 *   flight: { angleOfAttackRadians: 0.3 },
 *   air: { relativeHumidity: 0.8 },
 * });
 *
 * jet.add(vapor.mesh);
 * scene.add(jet);
 * ```
 */
export class WingVapor {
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
   * A shared flight, read every frame: its airspeed, angle of attack and
   * sideslip win over `flight`, and its altitude and day over `air`. null
   * flies only what is written
   */
  source: Flight | null;

  /** @internal */
  _airframe: VaporAirframe;
  /** @internal */
  _flight: VaporFlight;
  /** @internal */
  _air: VaporAir;
  /** @internal */
  _look: VaporLook;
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

  // The wing given as a table, if any, and the one being drawn
  /** @internal */
  _captured: WingShape | null;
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
  _lastMilliseconds = -1;

  constructor(options: WingVaporOptions = {}) {
    this._airframe = { ...defaultVaporAirframe(), ...options.airframe };
    this._flight = { ...defaultVaporFlight(), ...options.flight };
    this._air = { ...defaultVaporAir(), ...options.air };
    this._look = { ...defaultVaporLook(), ...options.look };
    this._effects = { ...defaultVaporEffects(), ...options.effects };

    this.object = options.object ?? null;
    this.source = options.source ?? null;

    this.uniforms = createVaporUniforms();
    this.uniforms.seed.value = (seeds++ * 7.31) % 100;
    this.setQuality(options.quality);

    this._table = createVaporTable();
    this._shapeTexture = createShapeTexture();
    this._trailTexture = createTrailTexture();
    this._captured = options.shape ?? null;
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

  get airframe(): Readonly<VaporAirframe> {
    return this._airframe;
  }

  get flight(): Readonly<VaporFlight> {
    return this._flight;
  }

  get air(): Readonly<VaporAir> {
    return this._air;
  }

  get look(): Readonly<VaporLook> {
    return this._look;
  }

  get effects(): Readonly<VaporEffects> {
    return this._effects;
  }

  /**
   * Change some of the flight and keep the rest. Cheap enough for every frame.
   * @param flight The airspeed, the angle of attack, or both
   */
  updateFlight(flight: Partial<VaporFlight>) {
    if (isUnchanged(this._flight, flight)) return;

    this._flight = { ...this._flight, ...flight };
    this._state = refresh(this);
  }

  /**
   * Change some of the day and keep the rest. Rewrites the condensation
   * table, a few hundred moist adiabats: fine every frame, but not free.
   * @param air The altitude, the temperature offset or the humidity
   */
  updateAir(air: Partial<VaporAir>) {
    if (isUnchanged(this._air, air)) return;

    this._air = { ...this._air, ...air };
    this._state = refresh(this);
  }

  /**
   * Change some of the airframe and keep the rest.
   * @param airframe What to change
   */
  updateAirframe(airframe: Partial<VaporAirframe>) {
    this._airframe = { ...this._airframe, ...airframe };
    this._shape = null;
    this._state = refresh(this);
  }

  /**
   * Draw the wing from a table rather than the airframe's trapezoid, or go
   * back to the trapezoid with null.
   * @param shape The wing, as `captureAirframe` measures it
   */
  setShape(shape: WingShape | null) {
    this._captured = shape;
    this._shape = null;
    this._state = refresh(this);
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

    this.applyCapture(measured);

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
    this.applyCapture(measured);

    return measured;
  }

  /**
   * Fly a measured airframe: from a capture, or baked ahead of time and read
   * back with `deserializeCapture`.
   * @param measured The fitted dials and the wing's table
   */
  applyCapture(measured: MeasuredAirframe) {
    this._airframe = { ...this._airframe, ...measured.airframe };
    this.setShape(measured.shape);
  }

  /**
   * Change some of the look and keep the rest.
   * @param look What to change
   */
  updateLook(look: Partial<VaporLook>) {
    if (isUnchanged(this._look, look)) return;

    this._look = { ...this._look, ...look };
    writeLook(this);
    this._state = refresh(this);
  }

  /**
   * Change what a frame may spend. Live, nothing rebuilds.
   * @param quality A preset's name, or the fields, over `high`
   */
  setQuality(quality?: VaporQualityName | Partial<VaporQuality>) {
    this.uniforms.maxSteps.value = resolveVaporQuality(quality).maxSteps;
  }

  /**
   * Change which phenomena are drawn. Rebuilds the material.
   * @param effects Which to draw, over every one on
   */
  setEffects(effects: Partial<VaporEffects>) {
    const next = { ...defaultVaporEffects(), ...effects };

    if (isUnchanged(this._effects, next)) return;

    this._effects = next;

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
