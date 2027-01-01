import { writeLook, writeAir, writeFlare } from "./conditions";
import {
  defaultCountermeasuresSettings,
  type CountermeasuresFrame,
  type CountermeasuresOptions,
  type CountermeasuresSettings,
  type CountermeasuresState,
} from "./countermeasuresOptions";
import {
  createGeometries,
  createMeshes,
  createSmokeMaterial,
  createSmokePuffs,
  type CountermeasuresMesh,
} from "./countermeasuresMeshes";
import {
  isUnchanged,
  pickSettings,
  EffectTimer,
  StatefulEffect,
  takeSettings,
  type Flight,
  type GlareUniforms,
  type Extinction,
  extinction,
  createGlareUniforms,
  createPuffUniforms,
  type PuffUniforms,
  type SceneBackdrop,
  canonicalFrame,
} from "@aeronautic/core";
import {
  type DataArrayTexture,
  type PointLight,
  Group,
  Matrix4,
  Vector3,
} from "three";
import { type Chaff, CHAFF } from "./chaff";
import type { Burning, Smoke, Cloud } from "./countermeasuresState";
import { type FlareMake, type Flare, FLARE } from "./flare";
import {
  type Program,
  type Payload,
  defaultProgram,
  programReleases,
} from "./program";
import { buildLights } from "./sceneLights";
import { createTrailUniforms } from "./trail";
import type { WakeSection } from "./wake";
import {
  type BurningFlare,
  type CountermeasuresAirframe,
  type CountermeasuresFlight,
  type CountermeasuresAir,
  type CountermeasuresLook,
  type CountermeasuresQualityName,
  type CountermeasuresQuality,
  defaultDispensers,
  type Dispenser,
  resolveFlare,
  resolveChaff,
  defaultCountermeasuresAirframe,
  defaultCountermeasuresFlight,
  defaultCountermeasuresAir,
  defaultCountermeasuresLook,
  resolveCountermeasuresQuality,
} from "./types";

/**
 * One aircraft's flare dispensers, and the flares they let go.
 *
 * Add `countermeasures.group` to the aircraft's model, and call `fire()`. It
 * needs three's `WebGPURenderer` (either backend) and reads the scene's depth,
 * so a flare behind the airframe has no glare.
 * @example
 * ```tsx
 * import { Countermeasures } from "@aeronautic/countermeasures";
 * import { Scene, Group } from "three";
 *
 * const scene = new Scene();
 * const jet = new Group();
 * const countermeasures = new Countermeasures();
 *
 * jet.add(countermeasures.group);
 * scene.add(jet);
 * countermeasures.fire();
 * ```
 */
export class Countermeasures extends StatefulEffect<CountermeasuresState> {
  /** Goes in the aircraft: the glare, and the lights lighting the scene */
  readonly group: Group;

  /** The glare's mesh. Its `userData.countermeasures` is this */
  readonly glare: CountermeasuresMesh;

  /** The trails' mesh: the flames left in the air behind the grains */
  readonly trail: CountermeasuresMesh;

  /** The smoke's mesh: what the flames burn to, left in the air */
  readonly smoke: CountermeasuresMesh;

  /** The chaff's mesh: a cloud each cartridge */
  readonly clouds: CountermeasuresMesh;

  /** How fast its clock runs, one being real time */
  timeScale = 1;

  /** The flight read every frame. null flies only the settings */
  flight: Flight | null;

  protected _settings!: CountermeasuresSettings;
  protected _state: CountermeasuresState = {
    burning: 0,
    pending: 0,
    smoking: 0,
    chaffClouds: 0,
  };

  /** @internal */
  _dispensers: readonly Dispenser[];
  /** @internal */
  _flare!: Flare;
  /** @internal */
  _chaff!: Chaff;
  protected _program!: Program;
  /** @internal */
  _airframe!: CountermeasuresAirframe;
  /** @internal */
  _flight!: CountermeasuresFlight;
  /** @internal */
  _air!: CountermeasuresAir;
  /** @internal */
  _look!: CountermeasuresLook;
  /** @internal */
  _quality: CountermeasuresQuality;

  /** @internal */
  readonly _frame = new Matrix4();
  protected _frameOptions: CountermeasuresFrame = {};
  /** @internal */
  readonly _glareUniforms: GlareUniforms;
  /** @internal */
  readonly _backdrop: SceneBackdrop | undefined;

  /** @internal */
  readonly _smokeUniforms: PuffUniforms = createPuffUniforms();

  /** The smoke's puffs, and whether any was laid last. @internal */
  _puffs: DataArrayTexture;
  /** @internal */
  _hasLaid = false;

  /** How many flares have left, ever. @internal */
  _launched = 0;
  protected _flares: BurningFlare[] = [];

  /** @internal */
  _lights: PointLight[] = [];
  /** @internal */
  readonly _picked: Burning[] = [];

  // The flare's make, worked out once, and as it burns in this air
  /** @internal */
  _lit!: Flare;
  /** @internal */
  _burnSeconds = 0;
  /** @internal */
  _endSeconds = 0;
  /** @internal */
  _smokeEverySeconds = 0.1;
  /** @internal */
  readonly _make: FlareMake = { luminousPerBand: 0, radiance: 1 };
  /** @internal */
  _color: readonly [number, number, number] = [1, 1, 1];
  /** @internal */
  readonly _trailUniforms = createTrailUniforms();

  /** Whether any flame was laid last. @internal */
  _hasFlames = false;

  // The chaff's, in this air
  /** @internal */
  _chaffFallMetersPerSecond = 0;
  /** @internal */
  _chaffCount = 0;
  /** @internal */
  _chaffTumbleRadiansPerSecond = 0;
  /** @internal */
  _chaffTiltRadians = 0;
  /** @internal */
  _glintStep = 0;
  /** @internal */
  _chaffSectionSquareMeters = 0;

  // The day's air
  /** @internal */
  _pressurePascals = 101_325;
  /** @internal */
  _temperatureKelvin = 281.65;
  /** @internal */
  _densityKilogramsPerCubicMeter = 1.225;
  /** @internal */
  _extinction: Extinction = extinction(23_000);
  /** @internal */
  _scattered = 0;
  /** @internal */
  _buoyancyRadiansPerSecond = 0;

  /** @internal */
  _burning: Burning[] = [];
  /** @internal */
  _smoke: Smoke[] = [];
  /** @internal */
  _clouds: Cloud[] = [];
  /** @internal */
  _queue: {
    timeSeconds: number;
    dispenser: number;
    payload: Payload;
  }[] = [];
  protected _nextDispenser = 0;

  // The aircraft's velocity through the air, world axes, as last flown,
  // and how far the air has moved from it since the smoke began
  /** @internal */
  readonly _velocity = new Vector3();
  /** @internal */
  readonly _drift = new Vector3();

  /** The wake last left, while it has anything to carry. @internal */
  _wake: WakeSection | null = null;

  /** @internal */
  _frameNumber = -1;
  /** @internal */
  readonly _timer = new EffectTimer();

  /** @internal */
  _readFrom: Flight | null = null;
  /** @internal */
  _readVersion = -1;

  constructor(options: CountermeasuresOptions = {}) {
    super();
    this.readSettings(options);
    this._dispensers = options.dispensers ?? defaultDispensers();
    this._quality = resolveCountermeasuresQuality(options.quality);
    this.flight = options.flight ?? null;

    this.group = new Group();
    this.group.name = "Countermeasures";
    this.group.userData.countermeasures = this;

    this._glareUniforms = createGlareUniforms();
    this._backdrop = options.backdrop;
    this._puffs = createSmokePuffs(this._quality);

    const { glare, trail, smoke, clouds } = createMeshes(this);

    this.glare = glare;
    this.trail = trail;
    this.smoke = smoke;
    this.clouds = clouds;
    this.group.add(glare, trail, smoke, clouds);

    this.setFrame(options.frame ?? {});
    writeFlare(this);
    writeAir(this);
    writeLook(this);
    buildLights(this);
  }

  /** The settings as given, to the constructor or `setSettings` */
  get settings(): Readonly<CountermeasuresSettings> {
    return this._settings;
  }

  get state(): Readonly<CountermeasuresState> {
    return this._state;
  }

  /** Where they leave from */
  get dispensers(): readonly Dispenser[] {
    return this._dispensers;
  }

  /** The flare's numbers */
  get flare(): Readonly<Flare> {
    return this._flare;
  }

  /** The chaff's numbers */
  get chaff(): Readonly<Chaff> {
    return this._chaff;
  }

  /**
   * The flares in the air, oldest first, as last drawn: where each is, how it
   * flies and whether it is lit. The list and what is in it are kept from frame
   * to frame, so copy what you keep.
   * @returns The flares
   * @example
   * ```tsx
   * import { Countermeasures } from "@aeronautic/countermeasures";
   *
   * const countermeasures = new Countermeasures();
   *
   * for (const { position, lit } of countermeasures.flares) {
   *   if (lit) console.log(position.y);
   * }
   * ```
   */
  get flares(): readonly BurningFlare[] {
    return this._flares;
  }

  get quality(): Readonly<CountermeasuresQuality> {
    return this._quality;
  }

  /** How fast the chaff sinks once bloomed, m/s, in this air */
  get chaffFallMetersPerSecond(): number {
    return this._chaffFallMetersPerSecond;
  }

  /** How far from level its fibres lie once bloomed, radians */
  get chaffTiltRadians(): number {
    return this._chaffTiltRadians;
  }

  /** How long one flare burns, seconds, in this air */
  get burnTimeSeconds(): number {
    return this._burnSeconds;
  }

  /**
   * Change the settings. It replaces them all: one left out goes back to its
   * default. To change one, spread the others:
   * `setSettings({ ...countermeasures.settings, salvo: 2 })`.
   * @param settings The settings
   */
  setSettings(settings: CountermeasuresSettings) {
    this.readSettings(settings);

    // What the flight gives wins again, from the next frame
    this._readVersion = -1;

    writeFlare(this);
    writeAir(this);
    writeLook(this);
  }

  /**
   * Add a dispenser.
   * @param dispenser Where it is, and which way it throws
   * @returns How to take it off
   */
  addDispenser(dispenser: Dispenser): () => void {
    this._dispensers = [...this._dispensers, dispenser];

    return () => {
      this._dispensers = this._dispensers.filter(
        (other) => other !== dispenser,
      );
    };
  }

  /**
   * Change how many are drawn and light the scene.
   * @param quality A preset's name, or the fields, over `high`
   */
  setQuality(
    quality?: CountermeasuresQualityName | Partial<CountermeasuresQuality>,
  ) {
    const next = resolveCountermeasuresQuality(quality);

    if (isUnchanged(this._quality, next)) return;

    this._quality = next;

    for (const [name, geometry] of Object.entries(createGeometries(next))) {
      const mesh = this[name as "glare" | "trail" | "smoke" | "clouds"];

      mesh.geometry.dispose();
      mesh.geometry = geometry;
    }

    this._puffs.dispose();
    this._puffs = createSmokePuffs(next);
    this._hasLaid = false;
    this.smoke.material.dispose();
    this.smoke.material = createSmokeMaterial(this);

    for (const gone of this._smoke.splice(
      0,
      Math.max(this._smoke.length - next.flares, 0),
    )) {
      gone.flare = null;
    }

    this._burning = this._burning.filter((flare) => flare.smoke.flare);
    this._clouds.splice(0, Math.max(this._clouds.length - next.chaff, 0));
    this._listFlares();
    buildLights(this);
  }

  /**
   * Move the aircraft's frame on the group.
   * @param frame Which ways are forward and up
   */
  setFrame(frame: CountermeasuresFrame) {
    this._frameOptions = frame;
    this._frame.copy(canonicalFrame(frame));
  }

  /** The aircraft's frame on the group, as last set */
  get frameOptions(): Readonly<CountermeasuresFrame> {
    return this._frameOptions;
  }

  /**
   * Run a program: its flares or its chaff leave over the next seconds, the
   * dispensers taking turns.
   * @param program The program, over the one set
   * @returns How many cartridges it lets go
   */
  fire(program?: Partial<Program>): number {
    const dispensers = this._dispensers.length;

    if (dispensers === 0) return 0;

    const nowSeconds = this.now();
    const releases = programReleases(
      { ...this._program, ...program },
      dispensers,
      this._nextDispenser,
    );

    for (const release of releases) {
      this._queue.push({
        timeSeconds: nowSeconds + release.timeSeconds,
        dispenser: release.dispenser,
        payload: release.payload,
      });
    }

    this._queue.sort((first, second) => first.timeSeconds - second.timeSeconds);
    this._nextDispenser = (this._nextDispenser + releases.length) % dispensers;
    this._count();

    return releases.length;
  }

  /**
   * Let one cartridge go now.
   * @param dispenser Which dispenser, by index. By default the next in turn
   * @param payload A flare, or chaff
   */
  release(dispenser?: number, payload: Payload = "flare") {
    const count = this._dispensers.length;

    if (count === 0) return;

    const index = dispenser ?? this._nextDispenser;

    this._queue.unshift({
      timeSeconds: this.now(),
      dispenser: index % count,
      payload,
    });
    this._nextDispenser = (index + 1) % count;
    this._count();
  }

  /**
   * The clock now, between frames: a press long after the last frame, in a
   * tab that has stopped drawing, leaves when it was pressed
   * @returns Seconds on the countermeasures' clock
   */
  protected now(): number {
    return this._timer.timeSeconds + this._timer.since(this.timeScale);
  }

  /** Cancel what the programs have still to let go */
  stop() {
    this._queue = [];
    this._count();
  }

  /** Put every flare out, clear the smoke and chaff, and what is to leave */
  clear() {
    this._queue = [];
    this._burning = [];
    this._smoke = [];
    this._clouds = [];
    this._wake = null;
    this._drift.set(0, 0, 0);
    this._listFlares();
    this._count();
  }

  /** Free the GPU resources and three's lights. It cannot be used afterwards */
  dispose() {
    this.clear();
    this.group.removeFromParent();

    // Out of a volume pass's scene too, if they were put there
    for (const mesh of [this.glare, this.trail, this.smoke, this.clouds]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }

    this._puffs.dispose();

    for (const light of this._lights) {
      light.removeFromParent();
      light.dispose();
    }

    this._lights = [];
  }

  /** List the flares an app sees. @internal @hot */
  _listFlares() {
    const { _flares: flares, _burning: burning } = this;

    for (let index = 0; index < burning.length; index++) {
      flares[index] = burning[index].seen;
    }

    flares.length = burning.length;
  }

  /** Say what is in the air, when it is not what was last said. @internal */
  _count() {
    const { burning, pending, smoking, chaffClouds } = this._state;

    if (
      burning === this._burning.length &&
      pending === this._queue.length &&
      smoking === this._smoke.length &&
      chaffClouds === this._clouds.length
    ) {
      return;
    }

    this._state = {
      burning: this._burning.length,
      pending: this._queue.length,
      smoking: this._smoke.length,
      chaffClouds: this._clouds.length,
    };
    this._notify();
  }

  protected readSettings(settings: CountermeasuresSettings) {
    this._settings = pickSettings(defaultCountermeasuresSettings(), settings);
    this._flare = resolveFlare(settings.flare, FLARE);
    this._chaff = resolveChaff(settings.chaff, CHAFF);
    this._program = takeSettings(defaultProgram(), settings);
    this._airframe = takeSettings(defaultCountermeasuresAirframe(), settings);
    this._flight = takeSettings(defaultCountermeasuresFlight(), settings);
    this._air = takeSettings(defaultCountermeasuresAir(), settings);
    this._look = takeSettings(defaultCountermeasuresLook(), settings);
    this.timeScale = settings.timeScale ?? 1;
  }
}
