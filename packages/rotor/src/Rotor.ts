import {
  canonicalFrame,
  createQuadGeometry,
  DepthSort,
  EFFECT_RENDER_ORDER,
  EffectTimer,
  isUnchanged,
  pickSettings,
  StatefulEffect,
  type Flight,
} from "@aeronautic/core";
import {
  Group,
  Matrix4,
  Mesh,
  Vector3,
  type BufferGeometry,
  type Material,
} from "three";
import type {
  MeshBasicNodeMaterial,
  MeshStandardNodeMaterial,
} from "three/webgpu";
import { readSettings, work, writeLook } from "./conditions";
import {
  createBladeMaterial,
  createBladeUniforms,
  createDiscGeometry,
} from "./drawing/bladeMaterial";
import { createDustMaterial, DUST_ATTRIBUTES } from "./drawing/dustMaterial";
import { createLookUniforms, type LookUniforms } from "./drawing/lookUniforms";
import {
  createVortexGeometry,
  createVortexMaterial,
  createVortexUniforms,
} from "./drawing/vortexMaterial";
import { DustCloud } from "./dust/DustCloud";
import { DustShade } from "./dust/DustShade";
import { LIFT_RINGS } from "./lifting";
import { downwashAt, wallJetHeight, type Outwash } from "./outwash";
import { beforeRender, toOutwash } from "./rotorFrame";
import type {
  RotorFrame,
  RotorOptions,
  RotorSettings,
  RotorState,
} from "./rotorOptions";
import type { RotorSurface } from "./surfaces";
import {
  resolveRotorQuality,
  type RotorAir,
  type RotorEffects,
  type RotorFlight,
  type RotorGeometry,
  type RotorGround,
  type RotorLook,
  type RotorQuality,
  type RotorQualityName,
} from "./types";

const NO_STATE: RotorState = {
  thrustNewtons: 0,
  inducedMetersPerSecond: 0,
  outwashMetersPerSecond: 0,
  heightMeters: 0,
  liftedKilogramsPerSecond: 0,
  tipCirculation: 0,
  vorticesCondense: false,
};

/**
 * One rotor: its blades blurred as a shutter sees them, its tips' vortices
 * where they condense, and the dust, sand, snow or spray its downwash lifts.
 *
 * Add `rotor.group` to the aircraft's model, at the hub. The ground is flat,
 * at `groundY` in the world, whose +Y is up. It needs three's
 * `WebGPURenderer` (either backend) and reads the scene's depth.
 * @example
 * ```tsx
 * import { Rotor } from "@aeronautic/rotor";
 * import { Group, Scene } from "three";
 *
 * const scene = new Scene();
 * const helicopter = new Group();
 * const rotor = new Rotor({ massKilograms: 8000, surface: "dust" });
 *
 * rotor.group.position.set(0, 3.8, 0);
 * helicopter.add(rotor.group);
 * scene.add(helicopter);
 * ```
 */
export class Rotor extends StatefulEffect<RotorState> {
  /** Goes in the aircraft, at the hub: the three meshes are in it */
  readonly group: Group;

  /** The blades' disc */
  readonly blades: Mesh<BufferGeometry, MeshStandardNodeMaterial>;

  /** The tips' vortices. Its `userData.rotor` is this */
  readonly vortices: Mesh<BufferGeometry, MeshBasicNodeMaterial>;

  /** The dust or the spray, in the world. Its `userData.rotor` is this */
  readonly cloud: Mesh<BufferGeometry, MeshBasicNodeMaterial>;

  /** How fast its clock runs, one being real time, over `effectClock`'s */
  timeScale = 1;

  /**
   * Where the first blade is, radians round from aft as the rotor turns.
   * Write it every frame to hold the blades to a model's own
   */
  azimuthRadians = 0;

  /** The flight read every frame. null flies only the settings */
  flight: Flight | null;

  protected _settings!: RotorSettings;
  protected _state = NO_STATE;
  protected _quality: RotorQuality;
  protected _effects: RotorEffects;
  protected _frameOptions: RotorFrame = {};

  /** @internal */
  _geometry!: RotorGeometry;
  /** @internal */
  _flight!: RotorFlight;
  /** @internal */
  _air!: RotorAir;
  /** @internal */
  _ground!: RotorGround;
  /** @internal */
  _look!: RotorLook;
  /** @internal */
  _surface!: RotorSurface;

  /** @internal */
  readonly _frame = new Matrix4();
  /** @internal */
  readonly _bladeUniforms = createBladeUniforms();
  /** @internal */
  readonly _vortexUniforms = createVortexUniforms();
  /** @internal */
  readonly _dustLight = createLookUniforms();
  /** @internal */
  readonly _vaporLight = createLookUniforms();

  // The downwash, and what it lifts
  /** @internal */
  _outwash: Outwash = {
    radiusMeters: 1,
    heightMeters: 0,
    inducedMetersPerSecond: 0,
    peakMetersPerSecond: 0,
    aftMeters: 0,
  };
  /** @internal */
  readonly _liftedShares = new Float64Array(LIFT_RINGS);
  /** @internal */
  _liftedKilogramsPerSecond = 0;
  /** @internal */
  _fallMetersPerSecond = 0;
  /** @internal */
  _grainExtinction = 0;
  /** @internal */
  _cloud: DustCloud;
  /** @internal */
  _order: DepthSort;
  /** @internal */
  readonly _shade = new DustShade();
  /** @internal */
  _sunHeight = 1;

  /** What the vortices' cloud was last worked out for. @internal */
  _cloudKey = "";
  /** @internal */
  _vorticesCondense = false;

  // Where the hub is, which way is aft along the ground, and where the wake
  // strikes it, in the world
  /** @internal */
  readonly _hub = new Vector3();
  /** @internal */
  readonly _aft = new Vector3(0, 0, 1);
  /** @internal */
  readonly _footprint = new Vector3();
  /** @internal */
  _heightMeters = 1000;

  /** @internal */
  _frameNumber = -1;
  /** @internal */
  readonly _timer = new EffectTimer();
  /** @internal */
  _readFrom: Flight | null = null;
  /** @internal */
  _readVersion = -1;

  constructor(options: RotorOptions = {}) {
    super();

    const { backdrop } = options;

    this.flight = options.flight ?? null;
    this._quality = resolveRotorQuality(options.quality);
    this._effects = {
      blades: true,
      tipVortices: true,
      outwash: true,
      ...options.effects,
    };
    this._cloud = new DustCloud(this._quality.puffs);
    this._order = new DepthSort(this._cloud.capacity);
    readSettings(this, options);
    this._settings = pickSettings(this.everySetting(), options);

    this.blades = new Mesh(
      createDiscGeometry(),
      createBladeMaterial(this._bladeUniforms),
    );
    this.vortices = new Mesh<BufferGeometry, MeshBasicNodeMaterial>(
      this.createVortices(),
      createVortexMaterial(this._vortexUniforms, this._vaporLight, backdrop),
    );
    this.cloud = new Mesh<BufferGeometry, MeshBasicNodeMaterial>(
      createQuadGeometry("puff", this._cloud.capacity, DUST_ATTRIBUTES),
      createDustMaterial(this._dustLight, backdrop),
    );

    this.group = new Group();
    this.group.name = "Rotor";
    this.setUp(this.blades, "RotorBlades");
    this.setUp(this.vortices, "RotorTipVortices", this._vaporLight);
    this.setUp(this.cloud, "RotorOutwash", this._dustLight);

    this.setFrame(options.frame ?? {});
    this.showEffects();
    writeLook(this);
    work(this);
  }

  /** What the rotor comes to: its lift, its downwash, what that lifts */
  get state(): Readonly<RotorState> {
    return this._state;
  }

  /** The settings as given, to the constructor or `setSettings` */
  get settings(): Readonly<RotorSettings> {
    return this._settings;
  }

  /** What of it is drawn */
  get effects(): Readonly<RotorEffects> {
    return this._effects;
  }

  /** How many puffs of dust or spray are in the air now */
  get airbornePuffs(): number {
    return this._cloud.count;
  }

  /**
   * Change the settings. It replaces them all: one left out goes back to its
   * default. To change one, spread the others:
   * `setSettings({ ...rotor.settings, surface: "water" })`.
   * @param settings The settings
   */
  setSettings(settings: RotorSettings) {
    const { blades } = this._geometry;
    const surface = this._surface;

    readSettings(this, settings);
    this._settings = pickSettings(this.everySetting(), settings);

    if (blades !== this._geometry.blades) this.rebuildVortices();

    // What is in the air is of the old ground: it would turn to the new one
    if (!isUnchanged(surface, this._surface)) this.clear();

    // What the flight gives wins again, from the next frame
    this._readVersion = -1;
    writeLook(this);
    work(this);
  }

  /**
   * Draw one of its effects, or stop. The dust it had in the air goes.
   * @param effect Which
   * @param isDrawn Whether to
   */
  setEffect(effect: keyof RotorEffects, isDrawn: boolean) {
    this._effects = { ...this._effects, [effect]: isDrawn };
    this.showEffects();
  }

  /**
   * Change how finely it is drawn. The dust in the air starts again.
   * @param quality A preset's name, or the fields, over `high`
   */
  setQuality(quality?: RotorQualityName | Partial<RotorQuality>) {
    const next = resolveRotorQuality(quality);

    if (isUnchanged(this._quality, next)) return;

    this._quality = next;
    this._cloud = new DustCloud(next.puffs);
    this._order = new DepthSort(this._cloud.capacity);
    this.cloud.geometry.dispose();
    this.cloud.geometry = createQuadGeometry(
      "puff",
      this._cloud.capacity,
      DUST_ATTRIBUTES,
    );
    this.rebuildVortices();
    work(this);
  }

  /**
   * Turn the rotor's frame on its group.
   * @param frame Which ways are forward and up
   */
  setFrame(frame: RotorFrame) {
    this._frameOptions = frame;
    this._frame.copy(canonicalFrame(frame));
  }

  /** Which ways are forward and up, as last set */
  get frameOptions(): Readonly<RotorFrame> {
    return this._frameOptions;
  }

  /** Take the dust or the spray out of the air, as after a jump */
  clear() {
    this._cloud.clear();
  }

  /**
   * How the rotor moves the air at a point, the wind with it: to bend grass
   * with, or to blow a windsock. As of the last frame drawn.
   * @param world Where, in the world
   * @param target Where to write it, metres per second
   * @returns `target`, in the world's axes
   * @hot
   */
  airVelocityAt(world: Vector3, target: Vector3): Vector3 {
    const { _aft: aft, _ground: ground, _outwash: flow } = this;
    const wind = ground.windMetersPerSecond;
    const flowed = downwashAt(flow, toOutwash(this, world), target);
    const { x, y, z } = flowed;

    // The ground holds the wind back, as high as the wall jet is
    const held = Math.min(
      Math.max(world.y - ground.groundY, 0) / wallJetHeight(flow, 0) + 0.3,
      1,
    );

    return target.set(
      x * aft.x - z * aft.z + wind[0] * held,
      y + wind[1] * held,
      x * aft.z + z * aft.x + wind[2] * held,
    );
  }

  /** Free the GPU resources. It cannot be used afterwards */
  dispose() {
    this.group.removeFromParent();

    for (const mesh of [this.blades, this.vortices, this.cloud]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      (mesh.material as Material).dispose();
    }
  }

  /** @internal */
  _setState(state: RotorState) {
    if (isUnchanged(this._state, state)) return;

    this._state = state;
    this._notify();
  }

  protected everySetting() {
    return {
      ...this._geometry,
      ...this._flight,
      ...this._air,
      ...this._ground,
      ...this._look,
      timeScale: 1,
    };
  }

  protected createVortices() {
    return createVortexGeometry(
      Math.max(this._quality.vortexSegments, 8),
      Math.max(Math.round(this._geometry.blades), 1),
    );
  }

  protected rebuildVortices() {
    this.vortices.geometry.dispose();
    this.vortices.geometry = this.createVortices();
    this._cloudKey = "";
  }

  protected showEffects() {
    const { blades, tipVortices, outwash } = this._effects;

    this.blades.visible = blades;
    this.vortices.visible = tipVortices;
    this.cloud.visible = outwash;

    if (!outwash) this.clear();
  }

  protected setUp(mesh: Mesh, name: string, light?: LookUniforms) {
    mesh.name = name;
    mesh.userData.rotor = this;
    mesh.frustumCulled = false;
    mesh.renderOrder = EFFECT_RENDER_ORDER;
    mesh.matrixAutoUpdate = false;
    mesh.matrixWorldAutoUpdate = false;
    mesh.onBeforeRender = beforeRender(this, mesh, light);
    this.group.add(mesh);
  }
}
