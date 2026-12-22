import { clearLights, rebuild } from "./rebuild";
import { writeAir, writeColors, writeLook } from "./conditions";
import type {
  LightsAirframe,
  LightsFrame,
  LightsOptions,
} from "./lightsOptions";
import {
  isUnchanged,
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
  type LightsSwitches,
  type NavigationDials,
  type AntiCollisionDials,
  type LightsAir,
  type LightsLook,
  type LightsIlluminate,
  type LightsQualityName,
  type LightsQuality,
  defaultLightSwitches,
  defaultNavigation,
  defaultAnticollision,
  defaultLightsAir,
  defaultLightsLook,
  defaultLightsIlluminate,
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
 * const lights = new Lights({ switches: { landing: true } });
 *
 * jet.add(lights.group);
 * scene.add(jet, lights.volumes);
 * ```
 */
export class Lights {
  /** Goes in the aircraft: the glare, and the lights lighting the scene */
  readonly group: Group;

  /** Goes in the scene, or a volume pass's: the beams' light in the air */
  readonly volumes: Group;

  /** The glare's mesh. Its `userData.lights` is this */
  readonly glare: Mesh<BufferGeometry, MeshBasicNodeMaterial>;

  /** How fast its clock runs, one being real time */
  timeScale = 1;

  /** A shared flight, read every frame. null lights only what is written */
  source: Flight | null;

  /** @internal */
  _airframe: LightsAirframe;
  /** @internal */
  _switches: LightsSwitches;
  /** @internal */
  _navigation: NavigationDials;
  /** @internal */
  _anticollision: AntiCollisionDials;
  /** @internal */
  _air: LightsAir;
  /** @internal */
  _look: LightsLook;
  /** @internal */
  _illuminate: LightsIlluminate;
  /** @internal */
  _quality: LightsQuality;
  /** @internal */
  _gear: number;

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
  _navigationLights: PlacedNavigation[] = [];
  /** @internal */
  _flashLights: PlacedFlash[] = [];
  /** @internal */
  _beamLights: PlacedBeam[] = [];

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
    this._airframe = {
      navigation: [],
      anticollision: [],
      beams: [],
      ...options.airframe,
    };
    this._switches = { ...defaultLightSwitches(), ...options.switches };
    this._navigation = { ...defaultNavigation(), ...options.navigation };
    this._anticollision = {
      ...defaultAnticollision(),
      ...options.anticollision,
    };
    this._air = { ...defaultLightsAir(), ...options.air };
    this._look = { ...defaultLightsLook(), ...options.look };
    this._illuminate = {
      ...defaultLightsIlluminate(),
      ...options.illuminate,
    };
    this._quality = resolveLightsQuality(options.quality);
    this._gear = options.gear ?? 1;

    this.source = options.source ?? null;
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
    rebuild(this);
  }

  get airframe(): Readonly<LightsAirframe> {
    return this._airframe;
  }

  get switches(): Readonly<LightsSwitches> {
    return this._switches;
  }

  get navigation(): Readonly<NavigationDials> {
    return this._navigation;
  }

  get anticollision(): Readonly<AntiCollisionDials> {
    return this._anticollision;
  }

  get air(): Readonly<LightsAir> {
    return this._air;
  }

  get look(): Readonly<LightsLook> {
    return this._look;
  }

  get illuminate(): Readonly<LightsIlluminate> {
    return this._illuminate;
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
   * Change where the lights are, and keep the rest. Rebuilds them.
   * @param airframe What to change
   */
  updateAirframe(airframe: Partial<LightsAirframe>) {
    if (isUnchanged(this._airframe, airframe)) return;

    this._airframe = { ...this._airframe, ...airframe };
    rebuild(this);
  }

  /**
   * Turn lights on or off.
   * @param switches What to change
   */
  updateSwitches(switches: Partial<LightsSwitches>) {
    if (isUnchanged(this._switches, switches)) return;

    this._switches = { ...this._switches, ...switches };
  }

  /**
   * Change some of the position lights' dials.
   * @param navigation What to change
   */
  updateNavigation(navigation: Partial<NavigationDials>) {
    if (isUnchanged(this._navigation, navigation)) return;

    this._navigation = { ...this._navigation, ...navigation };
    writeColors(this);
  }

  /**
   * Change some of the anti-collision lights' dials.
   * @param anticollision What to change
   */
  updateAntiCollision(anticollision: Partial<AntiCollisionDials>) {
    if (isUnchanged(this._anticollision, anticollision)) return;

    this._anticollision = { ...this._anticollision, ...anticollision };
    writeColors(this);
  }

  /**
   * Change some of the day and keep the rest.
   * @param air What to change
   */
  updateAir(air: Partial<LightsAir>) {
    if (isUnchanged(this._air, air)) return;

    this._air = { ...this._air, ...air };
    writeAir(this);
  }

  /**
   * Change some of the look and keep the rest.
   * @param look What to change
   */
  updateLook(look: Partial<LightsLook>) {
    if (isUnchanged(this._look, look)) return;

    this._look = { ...this._look, ...look };
    writeLook(this);
    writeAir(this);
  }

  /**
   * Change which lights light the scene. Rebuilds three's lights.
   * @param illuminate What to change
   */
  updateIlluminate(illuminate: Partial<LightsIlluminate>) {
    if (isUnchanged(this._illuminate, illuminate)) return;

    this._illuminate = { ...this._illuminate, ...illuminate };
    rebuild(this);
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
    rebuild(this);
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
}
