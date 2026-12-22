import { type Flight, writeSceneFog } from "@aeronautic/core";
import {
  type InstancedInterleavedBuffer,
  Vector3,
  Mesh,
  InstancedBufferGeometry,
  type Camera,
  type Object3D,
} from "three";
import type { MeshBasicNodeMaterial } from "three/webgpu";
import {
  AfterburnerNozzle,
  type AfterburnerNozzleOptions,
} from "./AfterburnerNozzle";
import {
  type AfterburnerHooks,
  type AfterburnerBackdrop,
} from "./afterburnerHooks";
import {
  type AfterburnerUniforms,
  createAfterburnerUniforms,
  writeAfterburnerProfile,
} from "./afterburnerUniforms";
import { createAfterburnerMaterial } from "./afterburnerMaterial";
import {
  tierOf,
  scratchFrustum,
  respond,
  place,
  sort,
  upload,
} from "./batchFrame";
import { scratchPosition, scratchMatrix } from "./scratch";
import { HULL_SIDES, grow, writeStatic } from "./batchGeometry";
import { copySlot, STATIC_STRIDE, DYNAMIC_STRIDE, PLACE } from "./batchLayout";
import { buildPlumeHull } from "./plumeHull";
import { PLUME_LOD_NEAR, PLUME_LOD_MID, PLUME_LOD_FAR } from "./plumeLevels";
import {
  type AfterburnerPresetName,
  type AfterburnerPreset,
  type AfterburnerQualityInput,
  resolveAfterburnerProfile,
  resolveAfterburnerQuality,
} from "./presets";
import type { AfterburnerProfile, AfterburnerQuality } from "./types";

const DEFAULT_CAPACITY = 64;

// The longest a frame may advance the flame, so a tab coming back from the
// background does not jump the plume a minute downstream
const MAX_DELTA_SECONDS = 0.1;

// How long a plume takes to follow its throttle, about as long as a burner
// takes to light
const DEFAULT_RESPONSE_SECONDS = 0.25;

/**
 * What one batch did in its last frame, by tier.
 */
export type AfterburnerStats = {
  nozzles: number;
  near: number;
  mid: number;
  far: number;
  culled: number;
};

/**
 * How a batch is set up.
 */
export type AfterburnerBatchOptions = {
  /** Which look nozzles start from, and the profile it brings */
  preset?: AfterburnerPresetName | AfterburnerPreset;

  /** The plume shape every nozzle shares, over the preset's. Applies live */
  profile?: Partial<AfterburnerProfile>;

  /** What a frame may spend. Only the octave count rebuilds the material */
  quality?: AfterburnerQualityInput;

  /** Whether to bend what is behind the plumes. Rebuilds the material */
  haze?: boolean;

  /** TSL to change what the plume is made of. Rebuilds the material */
  hooks?: AfterburnerHooks;

  /** How many nozzles to make room for up front. It grows past this */
  capacity?: number;

  /** How long, in seconds, a plume takes to follow its throttle. Zero is at once */
  responseSeconds?: number;

  /**
   * A shared flight: its altitude, airspeed and day win over the profile's,
   * and nozzles with a `throttleFrom` read their throttle from it
   */
  source?: Flight | null;

  /**
   * The opaque scene drawn in a pass of its own, for plumes drawn in another,
   * as `createVolumePass` sets up. Fixed for the batch's life
   */
  backdrop?: AfterburnerBackdrop;
};

/**
 * Any number of afterburner plumes, drawn as one instanced mesh.
 *
 * Add `batch.mesh` to the scene and add nozzles to the batch. It renders with
 * three's `WebGPURenderer` (either backend), reading the scene's depth so the
 * flame stops at whatever is in front of it.
 * @example
 * ```tsx
 * import { AfterburnerBatch } from "@aeronautic/afterburner";
 * import { Scene, Group } from "three";
 *
 * const scene = new Scene();
 * const jet = new Group();
 * const batch = new AfterburnerBatch({ preset: "afterburner" });
 *
 * scene.add(jet, batch.mesh);
 *
 * const nozzle = batch.add({ object: jet });
 *
 * nozzle.throttle = 1.1;
 * ```
 */
export class AfterburnerBatch {
  /**
   * The mesh to put in the scene. Its `userData.afterburnerBatch` is this, for finding
   * every one in a scene
   */
  readonly mesh: Mesh<InstancedBufferGeometry, MeshBasicNodeMaterial>;

  /** The uniforms every variant of the material shares */
  readonly uniforms: AfterburnerUniforms;

  /** How fast the flame's clock runs, one being real time */
  timeScale = 1;

  /**
   * How long, in seconds, a plume takes to follow its throttle: the time
   * constant it eases in by, so a burner lights over a few tenths of a second
   * as a real one does, rather than in a frame. Zero follows at once
   */
  responseSeconds = DEFAULT_RESPONSE_SECONDS;

  /**
   * A shared flight, read every frame: its altitude, airspeed and day win
   * over the profile's, and nozzles with a `throttleFrom` read theirs from it
   * throttle. null leaves the batch to what is written to it
   */
  source: Flight | null;

  /** Plumes shorter than this share of the screen height are not drawn */
  minScreenFraction = 0.001;

  /** Past this, in metres, the eddies are dropped */
  detailDistanceMeters = 900;

  /** Past this, a plume is one sample */
  cheapDistanceMeters = 3000;

  /** Which look nozzles start from */
  readonly preset: AfterburnerPresetName | AfterburnerPreset | undefined;

  /** @internal */
  _profile: AfterburnerProfile;

  // Counts the profile's changes, for what is worked out from it
  /** @internal */
  _profileVersion = 0;

  protected _quality: AfterburnerQuality;
  protected _haze: boolean;
  protected _hooks: AfterburnerHooks | undefined;
  protected readonly _backdrop: AfterburnerBackdrop | undefined;

  protected _materials = new Map<boolean, MeshBasicNodeMaterial>();

  /** @internal */
  _nozzles: AfterburnerNozzle[] = [];
  /** @internal */
  _capacity = 0;
  protected _added = 0;

  /** @internal */
  _static!: InstancedInterleavedBuffer;
  /** @internal */
  _dynamic!: InstancedInterleavedBuffer;

  /** @internal */
  _staticFrom = Infinity;
  /** @internal */
  _staticTo = 0;
  /** @internal */
  _dynamicFrom = Infinity;
  /** @internal */
  _dynamicTo = 0;

  /** @internal */
  _anchor = new Vector3();
  /** @internal */
  _anchored = false;

  protected _frame = -1;
  protected _lastMilliseconds = -1;

  // The source last read, and at which of its writes
  protected _readFrom: Flight | null = null;
  protected _readVersion = -1;

  protected _camera: Camera | null = null;

  protected _stats: AfterburnerStats = {
    nozzles: 0,
    near: 0,
    mid: 0,
    far: 0,
    culled: 0,
  };

  constructor(options: AfterburnerBatchOptions = {}) {
    this.preset = options.preset;
    this.responseSeconds = options.responseSeconds ?? DEFAULT_RESPONSE_SECONDS;
    this.source = options.source ?? null;
    this._profile = resolveAfterburnerProfile(options.profile, options.preset);
    this._quality = resolveAfterburnerQuality(options.quality);
    this._haze = options.haze ?? true;
    this._hooks = options.hooks;
    this._backdrop = options.backdrop;

    this.uniforms = createAfterburnerUniforms(this._profile);
    this.writeQuality();

    const geometry = new InstancedBufferGeometry();
    const hull = buildPlumeHull(HULL_SIDES);

    geometry.setAttribute("position", hull.getAttribute("position"));
    geometry.setIndex(hull.getIndex());
    geometry.instanceCount = 0;

    const mesh = new Mesh(geometry, this.materialFor(false));

    mesh.name = "AfterburnerBatch";
    mesh.userData.afterburnerBatch = this;
    mesh.frustumCulled = false;

    // The mesh's world matrix is the anchor and nothing else, whatever it is
    // parented to: the nozzles are placed in world space
    mesh.matrixAutoUpdate = false;
    mesh.matrixWorldAutoUpdate = false;

    // Drawn with the transparent things, after the opaque scene it reads
    mesh.renderOrder = 1;

    mesh.onBeforeRender = (renderer, scene, camera) =>
      this.update(
        renderer as unknown as { info: { frame: number } },
        scene,
        camera,
      );

    this.mesh = mesh;

    grow(this, options.capacity ?? DEFAULT_CAPACITY);
  }

  /** Every nozzle in the batch, in slot order */
  get nozzles(): readonly AfterburnerNozzle[] {
    return this._nozzles;
  }

  /** How the plumes are shaped */
  get profile(): Readonly<AfterburnerProfile> {
    return this._profile;
  }

  /**
   * Reshape every plume. Live: nothing rebuilds.
   * @param profile What to change, over the batch's preset and the defaults
   */
  setProfile(profile?: Partial<AfterburnerProfile>) {
    this._profile = resolveAfterburnerProfile(profile, this.preset);
    this._profileVersion++;

    writeAfterburnerProfile(this.uniforms, this._profile);
  }

  /**
   * Change some of the profile and keep the rest, such as `altitudeMeters` as the
   * formation climbs. Uniforms only, so cheap to call every frame.
   * @param profile What to change, over the profile as it stands
   */
  updateProfile(profile: Partial<AfterburnerProfile>) {
    this.setProfile({ ...this._profile, ...profile });
  }

  /** What a frame may spend */
  get quality(): Readonly<AfterburnerQuality> {
    return this._quality;
  }

  /**
   * Change what a frame may spend. Only a new octave count rebuilds.
   * @param quality A name, or step counts and octaves
   */
  setQuality(quality?: AfterburnerQualityInput) {
    const next = resolveAfterburnerQuality(quality);
    const rebuild = next.turbulenceOctaves !== this._quality.turbulenceOctaves;

    this._quality = next;
    this.writeQuality();

    if (rebuild) {
      this.rebuild();
    }
  }

  /**
   * Change whether the plumes bend what is behind them. Rebuilds.
   * @param haze On or off
   */
  setHaze(haze: boolean) {
    if (haze !== this._haze) {
      this._haze = haze;
      this.rebuild();
    }
  }

  /**
   * Change the TSL hooks. Rebuilds.
   * @param hooks The new hooks
   */
  setHooks(hooks: AfterburnerHooks | undefined) {
    if (hooks !== this._hooks) {
      this._hooks = hooks;
      this.rebuild();
    }
  }

  /**
   * Add a nozzle.
   * @param options Where it is, how it looks and how hard it runs
   * @returns The nozzle, to drive or remove
   */
  add(options: AfterburnerNozzleOptions = {}): AfterburnerNozzle {
    const nozzle = new AfterburnerNozzle(
      this,
      options,
      (this._added++ * 7.31) % 1000,
    );

    if (this._nozzles.length >= this._capacity) {
      grow(this, this._capacity * 2);
    }

    nozzle._slot = this._nozzles.length;
    this._nozzles.push(nozzle);

    this.mesh.geometry.instanceCount = this._nozzles.length;

    writeStatic(this, nozzle);
    this._writeThrottle(nozzle);

    // Placed on the next frame, when its object's matrix is current
    this.chooseMaterial();

    return nozzle;
  }

  /**
   * Take a nozzle out. The last nozzle moves into its slot.
   * @param nozzle The nozzle
   */
  remove(nozzle: AfterburnerNozzle) {
    if (nozzle._batch !== this) {
      return;
    }

    const slot = nozzle._slot;
    const last = this._nozzles.length - 1;

    nozzle._batch = null;
    nozzle._slot = -1;

    if (slot !== last) {
      const moved = this._nozzles[last];

      this._nozzles[slot] = moved;
      moved._slot = slot;

      copySlot(this._static, last, slot, STATIC_STRIDE);
      copySlot(this._dynamic, last, slot, DYNAMIC_STRIDE);

      this.markStatic(slot);
      this.markDynamic(slot);
    }

    this._nozzles.pop();
    this.mesh.geometry.instanceCount = this._nozzles.length;

    if (this._nozzles.length === 0) {
      this._anchored = false;
    }

    this.chooseMaterial();
  }

  /**
   * How the last frame's plumes split across the tiers, worked out on demand.
   * @returns The stats, one object reused between calls
   */
  stats(): Readonly<AfterburnerStats> {
    const stats = this._stats;

    stats.nozzles = this._nozzles.length;
    stats.near = stats.mid = stats.far = stats.culled = 0;

    const camera = this._camera;

    if (camera === null) {
      return stats;
    }

    const projection = camera.projectionMatrix.elements;
    const screenScale = 2 / projection[5];

    scratchFrustum.setFromProjectionMatrix(
      scratchMatrix.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      ),
    );

    camera.getWorldPosition(scratchPosition);

    for (const nozzle of this._nozzles) {
      const tier = tierOf(this, nozzle, screenScale);

      if (tier === PLUME_LOD_NEAR) {
        stats.near++;
      } else if (tier === PLUME_LOD_MID) {
        stats.mid++;
      } else if (tier === PLUME_LOD_FAR) {
        stats.far++;
      } else {
        stats.culled++;
      }
    }

    return stats;
  }

  /** Free the GPU resources. The batch cannot be used afterwards */
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();

    for (const material of this._materials.values()) {
      material.dispose();
    }

    this._materials.clear();

    for (const nozzle of this._nozzles) {
      nozzle._batch = null;
    }

    this._nozzles = [];
  }

  /** @internal */
  _writeStatic(nozzle: AfterburnerNozzle) {
    writeStatic(this, nozzle);
    this.chooseMaterial();
  }

  /** @internal */
  _writeThrottle(nozzle: AfterburnerNozzle) {
    this._dynamic.array[nozzle._slot * DYNAMIC_STRIDE + PLACE + 3] =
      nozzle._drawn;

    this.markDynamic(nozzle._slot);
  }

  /**
   * Bring the instances up to date, just before the mesh is drawn.
   * @param renderer The renderer drawing it
   * @param scene The scene it is drawn in, for its fog
   * @param camera The camera it is drawn from
   */
  protected update(
    renderer: { info: { frame: number } },
    scene: Object3D,
    camera: Camera,
  ) {
    // Per camera: what the projection makes of a metre
    const projection = camera.projectionMatrix.elements;
    const screenScale = projection[15] === 0 ? 2 / projection[5] : 1;

    this.uniforms.screenScale.value = screenScale;
    this.uniforms.minScreenSpan.value = screenScale * this.minScreenFraction;
    this.uniforms.detailDistance.value = this.detailDistanceMeters;
    this.uniforms.cheapDistance.value = this.cheapDistanceMeters;

    // Per scene: one batch may be drawn into more than one
    writeSceneFog(this.uniforms.fog, scene);

    this._camera = camera;

    // Per frame, however many cameras draw it
    const frame = renderer.info.frame;

    if (frame === this._frame) {
      return;
    }

    this._frame = frame;

    this.readSource();

    const now = performance.now();

    if (this._lastMilliseconds >= 0) {
      const deltaSeconds =
        Math.min(MAX_DELTA_SECONDS, (now - this._lastMilliseconds) / 1000) *
        this.timeScale;

      this.uniforms.time.value += deltaSeconds;
      respond(this, deltaSeconds);
    }

    this._lastMilliseconds = now;

    place(this);
    sort(this, camera);
    upload(this);
  }

  /**
   * Take the air and the throttle from the shared flight, if there is one and
   * it changed since the last frame.
   */
  protected readSource() {
    const source = this.source;

    if (
      !source ||
      (source === this._readFrom && source.version === this._readVersion)
    ) {
      return;
    }

    this._readFrom = source;
    this._readVersion = source.version;

    const values = source.values;

    for (const nozzle of this._nozzles) {
      const from = nozzle.throttleFrom;

      if (from) {
        nozzle.throttle = from(values);
      }
    }

    const profile = this._profile;

    if (
      profile.altitudeMeters !== values.altitudeMeters ||
      profile.airspeedMetersPerSecond !== values.airspeedMetersPerSecond ||
      profile.temperatureOffsetKelvin !== values.temperatureOffsetKelvin
    ) {
      // The batch's own copy, made when it was set: written in place, so a
      // flight that climbs every frame allocates nothing
      profile.altitudeMeters = values.altitudeMeters;
      profile.airspeedMetersPerSecond = values.airspeedMetersPerSecond;
      profile.temperatureOffsetKelvin = values.temperatureOffsetKelvin;
      this._profileVersion++;

      writeAfterburnerProfile(this.uniforms, profile);
    }
  }

  /** @internal */
  markStatic(slot: number) {
    this._staticFrom = Math.min(this._staticFrom, slot);
    this._staticTo = Math.max(this._staticTo, slot + 1);
  }

  /** @internal */
  markDynamic(slot: number) {
    this._dynamicFrom = Math.min(this._dynamicFrom, slot);
    this._dynamicTo = Math.max(this._dynamicTo, slot + 1);
  }

  protected writeQuality() {
    this.uniforms.nearSteps.value = this._quality.nearSteps;
    this.uniforms.midSteps.value = this._quality.midSteps;
  }

  /**
   * Whether any nozzle bends what is behind it, which needs a copy of the frame.
   * @returns Whether the haze variant is wanted
   */
  protected wantsHaze(): boolean {
    return (
      this._haze &&
      this._nozzles.some((nozzle) => nozzle._params.refractionMeters > 0)
    );
  }

  protected chooseMaterial() {
    const material = this.materialFor(this.wantsHaze());

    if (this.mesh.material !== material) {
      this.mesh.material = material;
    }
  }

  /**
   * The material for one variant, built the first time it is asked for.
   * @param haze Whether it bends the background
   * @returns The material
   */
  protected materialFor(haze: boolean): MeshBasicNodeMaterial {
    let material = this._materials.get(haze);

    if (material === undefined) {
      material = createAfterburnerMaterial({
        octaves: this._quality.turbulenceOctaves,
        haze,
        hooks: this._hooks,
        uniforms: this.uniforms,
        backdrop: this._backdrop,
      }).material;

      this._materials.set(haze, material);
    }

    return material;
  }

  /** Throw every built material away, and choose again */
  protected rebuild() {
    const current = this.mesh.material;

    for (const material of this._materials.values()) {
      if (material !== current) {
        material.dispose();
      }
    }

    this._materials.clear();
    this.chooseMaterial();

    // Disposed only once the mesh has let go of it
    if (this.mesh.material !== current) {
      current.dispose();
    }
  }
}
