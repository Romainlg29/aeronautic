import {
  clearLights,
  mount,
  placeFlash,
  placeLanding,
  placeNavigation,
  remakeBeams,
} from "./mountLights";
import { writeAir, writeLook } from "./conditions";
import {
  defaultLightsSettings,
  type LightsFrame,
  type LightsOptions,
  type LightsSettings,
  type LightsState,
} from "./lightsOptions";
import {
  isUnchanged,
  pickSettings,
  StatefulEffect,
  takeSettings,
  type SceneBackdrop,
  type Flight,
  type GlareUniforms,
  type Extinction,
  extinction,
  createGlareUniforms,
  createGlareGeometry,
  createGlareMaterial,
  canonicalFrame,
} from "@aeronautic/core";
import {
  Group,
  Mesh,
  type BufferGeometry,
  Matrix4,
  Vector3,
  type PerspectiveCamera,
} from "three";
import { type MeshBasicNodeMaterial, DoubleSide } from "three/webgpu";
import { createBeamGeometry } from "./beamGeometry";
import { drawGlare } from "./drawing/drawGlare";
import type {
  PlacedNavigation,
  PlacedFlash,
  PlacedBeam,
  Placed,
  Renderer,
} from "./placed";
import {
  type AntiCollisionLightOptions,
  type LandingLightOptions,
  type LightsAir,
  type LightsLook,
  type LightsQualityName,
  type LightsQuality,
  type MountedLight,
  type NavigationLightOptions,
  defaultLightsAir,
  defaultLightsLook,
  resolveLightsQuality,
} from "./types";

/**
 * One aircraft's lights: position lights, beacons, strobes and landing lights.
 *
 * Add `lights.group` to the aircraft's model, and `lights.volumes` to the
 * scene, or to a volume pass's scene. It needs three's `WebGPURenderer`
 * (either backend) and reads the scene's depth, so a light hidden behind the
 * airframe has no glare.
 * @example
 * ```tsx
 * import { Lights } from "@aeronautic/lights";
 * import { Scene, Group } from "three";
 *
 * const scene = new Scene();
 * const jet = new Group();
 * const lights = new Lights({ visibilityMeters: 10_000 });
 *
 * lights.addNavigationLight({ side: "left", at: [-7, 0, 1] });
 * jet.add(lights.group);
 * scene.add(jet, lights.volumes);
 * ```
 */
export class Lights extends StatefulEffect<LightsState> {
  /** Goes in the aircraft: the glare, and the lights lighting the scene */
  readonly group: Group;

  /** Goes in the scene, or a volume pass's: the beams' light in the air */
  readonly volumes: Group;

  /** The glare's mesh. Its `userData.lights` is this */
  readonly glare: Mesh<BufferGeometry, MeshBasicNodeMaterial>;

  /** How fast its clock runs, one being real time */
  timeScale = 1;

  /** The flight read every frame. null reads only the settings */
  flight: Flight | null;

  protected _settings!: LightsSettings;
  protected _state: LightsState = { lit: 0, isGearDown: true };

  /** @internal */
  _air!: LightsAir;
  /** @internal */
  _look!: LightsLook;
  /** @internal */
  _gear!: number;
  /** @internal */
  _quality: LightsQuality;

  /** @internal */
  readonly _frame = new Matrix4();
  protected _frameOptions: LightsFrame = {};
  /** @internal */
  readonly _forward = new Vector3(0, 0, -1);
  /** @internal */
  readonly _backdrop: SceneBackdrop | undefined;

  /** @internal */
  readonly _glareUniforms: GlareUniforms;
  /** @internal */
  readonly _beamGeometry = createBeamGeometry();

  /** @internal */
  readonly _navigationLights: PlacedNavigation[] = [];
  /** @internal */
  readonly _flashLights: PlacedFlash[] = [];
  /** @internal */
  readonly _beamLights: PlacedBeam[] = [];

  // All of them, in the order their glare is laid in
  /** @internal */
  _allLights: readonly Placed[] = [];

  /** @internal */
  _extinction: Extinction = extinction(23_000);

  /** The camera's exposure the beams' reach was last worked out for. @internal */
  _display = 1;
  /** @internal */
  _density = 1;
  /** @internal */
  _scattered = 0;

  // The aircraft's axes in the world: aft, up and left
  /** @internal */
  readonly _aft = new Vector3(1, 0, 0);
  /** @internal */
  readonly _up = new Vector3(0, 1, 0);
  /** @internal */
  readonly _left = new Vector3(0, 0, 1);

  /** @internal */
  _timeSeconds = 0;
  /** @internal */
  _deltaSeconds = 0;
  /** @internal */
  _frameNumber = -1;
  /** @internal */
  _lastMilliseconds = -1;

  /** @internal */
  _readFrom: Flight | null = null;
  /** @internal */
  _readVersion = -1;

  constructor(options: LightsOptions = {}) {
    super();
    this.readSettings(options);
    this._quality = resolveLightsQuality(options.quality);

    this.flight = options.flight ?? null;
    this._backdrop = options.backdrop;

    this.group = new Group();
    this.group.name = "Lights";
    this.group.userData.lights = this;

    this.volumes = new Group();
    this.volumes.name = "LightsVolumes";

    this._glareUniforms = createGlareUniforms();

    const glare = new Mesh(
      createGlareGeometry(0),
      createGlareMaterial(this._glareUniforms, options.backdrop),
    );

    glare.name = "LightsGlare";
    glare.userData.lights = this;
    glare.frustumCulled = false;
    glare.renderOrder = 2;
    glare.material.side = DoubleSide;
    glare.onBeforeRender = (renderer, scene, camera) =>
      drawGlare(
        this,
        renderer as unknown as Renderer,
        scene,
        camera as PerspectiveCamera,
      );

    this.glare = glare;

    // Laid on the screen, it is drawn wherever it is: in the pass, when
    // there is one, so the sky drawn behind its contents leaves it be
    (options.backdrop ? this.volumes : this.group).add(glare);

    this.setFrame(options.frame ?? {});
    writeLook(this);
    writeAir(this);

    for (const light of options.navigationLights ?? []) {
      this.addNavigationLight(light);
    }

    for (const light of options.antiCollisionLights ?? []) {
      this.addAntiCollisionLight(light);
    }

    for (const light of options.landingLights ?? []) {
      this.addLandingLight(light);
    }
  }

  /** The settings as given, to the constructor or `setSettings` */
  get settings(): Readonly<LightsSettings> {
    return this._settings;
  }

  get state(): Readonly<LightsState> {
    return this._state;
  }

  /** @internal */
  _setState(lit: number, isGearDown: boolean) {
    this._state = { lit, isGearDown };
    this._notify();
  }

  /** The landing gear, 0 up to 1 down */
  get gear(): number {
    return this._gear;
  }

  /** The air's extinction now, per metre at 680, 550 and 440 nm */
  get extinction(): Readonly<Extinction> {
    return this._extinction;
  }

  /**
   * Change the settings. It replaces them all: one left out goes back to its
   * default. To change one, spread the others:
   * `setSettings({ ...lights.settings, visibilityMeters: 5000 })`.
   * @param settings The settings
   */
  setSettings(settings: LightsSettings) {
    this.readSettings(settings);

    // What the flight gives wins again, from the next frame
    this._readVersion = -1;

    writeLook(this);
    writeAir(this);
  }

  /**
   * Add a position light.
   * @param light Which side, where, and how strong
   * @returns Its switch, and how to take it off
   */
  addNavigationLight(light: NavigationLightOptions): MountedLight {
    return mount(this, this._navigationLights, placeNavigation(this, light));
  }

  /**
   * Add a beacon or a strobe.
   * @param light Where, and how it flashes
   * @returns Its switch, and how to take it off
   */
  addAntiCollisionLight(light: AntiCollisionLightOptions): MountedLight {
    return mount(this, this._flashLights, placeFlash(this, light));
  }

  /**
   * Add a landing or a taxi light.
   * @param light Where, its lamp and what it is on
   * @returns Its switch, and how to take it off
   */
  addLandingLight(light: LandingLightOptions): MountedLight {
    return mount(this, this._beamLights, placeLanding(this, light));
  }

  /**
   * Move the landing gear, for the lamps on it.
   * @param gear 0 up to 1 down
   */
  setGear(gear: number) {
    this._gear = gear;
  }

  /**
   * Change how finely the beams are drawn. Rebuilds their materials.
   * @param quality A preset's name, or the fields, over `high`
   */
  setQuality(quality?: LightsQualityName | Partial<LightsQuality>) {
    const next = resolveLightsQuality(quality);

    if (isUnchanged(this._quality, next)) return;

    this._quality = next;
    remakeBeams(this);
  }

  /**
   * Move the aircraft's frame on the group.
   * @param frame Its origin, and which ways are forward and up
   */
  setFrame(frame: LightsFrame) {
    this._frameOptions = frame;
    this._frame.copy(canonicalFrame(frame));
    this._forward.setFromMatrixColumn(this._frame, 0).negate().normalize();
  }

  /** The aircraft's frame on the group, as last set */
  get frameOptions(): Readonly<LightsFrame> {
    return this._frameOptions;
  }

  /** Free the GPU resources and three's lights. It cannot be used afterwards */
  dispose() {
    clearLights(this);
    this.group.removeFromParent();
    this.volumes.removeFromParent();
    this.glare.geometry.dispose();
    this.glare.material.dispose();
    this._beamGeometry.dispose();
  }

  protected readSettings(settings: LightsSettings) {
    this._settings = pickSettings(defaultLightsSettings(), settings);
    this._air = takeSettings(defaultLightsAir(), settings);
    this._look = takeSettings(defaultLightsLook(), settings);
    this._gear = settings.gear ?? 1;
    this.timeScale = settings.timeScale ?? 1;
  }
}
