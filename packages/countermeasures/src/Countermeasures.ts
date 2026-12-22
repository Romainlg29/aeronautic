import { writeChaff, writeLook, writeAir, writeFlare } from "./conditions";
import type {
  CountermeasuresOptions,
  CountermeasuresFrame,
} from "./countermeasuresOptions";
import {
  createGeometries,
  createMeshes,
  type CountermeasuresMesh,
} from "./countermeasuresMeshes";
import {
  isUnchanged,
  type Flight,
  type GlareUniforms,
  type Extinction,
  extinction,
  createGlareUniforms,
  canonicalFrame,
} from "@aeronautic/core";
import { type PointLight, Group, Matrix4, Vector3 } from "three";
import { type ChaffName, type Chaff, CHAFF } from "./chaff";
import type { Burning, Smoke, Cloud } from "./countermeasuresState";
import { type FlareMake, type FlareName, type Flare, FLARE } from "./flare";
import {
  type Program,
  type Payload,
  defaultProgram,
  programReleases,
} from "./program";
import { buildLights } from "./sceneLights";
import { TRAIL_COLOR_STEPS } from "./trail";
import {
  type CountermeasuresAirframe,
  type CountermeasuresFlight,
  type CountermeasuresAir,
  type CountermeasuresLook,
  type CountermeasuresQualityName,
  type CountermeasuresQuality,
  defaultCountermeasuresAirframe,
  resolveFlare,
  resolveChaff,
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
export class Countermeasures {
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

  /** A shared flight, read every frame. null flies only what is written */
  source: Flight | null;

  /** @internal */
  _airframe: CountermeasuresAirframe;
  /** @internal */
  _flare: Flare;
  /** @internal */
  _chaff: Chaff;
  protected _program: Program;
  /** @internal */
  _flight: CountermeasuresFlight;
  /** @internal */
  _air: CountermeasuresAir;
  /** @internal */
  _look: CountermeasuresLook;
  /** @internal */
  _quality: CountermeasuresQuality;

  /** @internal */
  readonly _frame = new Matrix4();
  protected _frameOptions: CountermeasuresFrame = {};
  /** @internal */
  readonly _glareUniforms: GlareUniforms;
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
  _trailColors: Float32Array = new Float32Array((TRAIL_COLOR_STEPS + 1) * 3);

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

  constructor(options: CountermeasuresOptions = {}) {
    this._airframe = {
      ...defaultCountermeasuresAirframe(),
      ...options.airframe,
    };
    this._flare = resolveFlare(options.flare, FLARE);
    this._chaff = resolveChaff(options.chaff, CHAFF);
    this._program = { ...defaultProgram(), ...options.program };
    this._flight = {
      ...defaultCountermeasuresFlight(),
      ...options.flight,
    };
    this._air = { ...defaultCountermeasuresAir(), ...options.air };
    this._look = { ...defaultCountermeasuresLook(), ...options.look };
    this._quality = resolveCountermeasuresQuality(options.quality);
    this.source = options.source ?? null;

    this.group = new Group();
    this.group.name = "Countermeasures";
    this.group.userData.countermeasures = this;

    this._glareUniforms = createGlareUniforms();

    const { glare, trail, smoke, clouds } = createMeshes(
      this,
      this._glareUniforms,
      options.backdrop,
    );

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

  get airframe(): Readonly<CountermeasuresAirframe> {
    return this._airframe;
  }

  get flare(): Readonly<Flare> {
    return this._flare;
  }

  get chaff(): Readonly<Chaff> {
    return this._chaff;
  }

  get program(): Readonly<Program> {
    return this._program;
  }

  get flight(): Readonly<CountermeasuresFlight> {
    return this._flight;
  }

  get air(): Readonly<CountermeasuresAir> {
    return this._air;
  }

  get look(): Readonly<CountermeasuresLook> {
    return this._look;
  }

  get quality(): Readonly<CountermeasuresQuality> {
    return this._quality;
  }

  /** How many flares are burning now */
  get burning(): number {
    return this._burning.length;
  }

  /** How many are still to leave, of the programs fired */
  get pending(): number {
    return this._queue.length;
  }

  /** How many smoke trails are in the air */
  get smoking(): number {
    return this._smoke.length;
  }

  /** How many chaff clouds are in the air */
  get chaffClouds(): number {
    return this._clouds.length;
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
   * Change where the dispensers are, and keep the rest.
   * @param airframe What to change
   */
  updateAirframe(airframe: Partial<CountermeasuresAirframe>) {
    if (isUnchanged(this._airframe, airframe)) return;

    this._airframe = { ...this._airframe, ...airframe };
  }

  /**
   * Change the flare: a make by name, or some of its fields.
   * @param flare What to change
   */
  updateFlare(flare: FlareName | Partial<Flare>) {
    const next =
      typeof flare === "string"
        ? resolveFlare(flare, FLARE)
        : { ...this._flare, ...flare };

    if (isUnchanged(this._flare, next)) return;

    this._flare = next;
    writeFlare(this);
  }

  /**
   * Change the chaff: a payload by name, or some of its fields.
   * @param chaff What to change
   */
  updateChaff(chaff: ChaffName | Partial<Chaff>) {
    const next =
      typeof chaff === "string"
        ? resolveChaff(chaff, CHAFF)
        : { ...this._chaff, ...chaff };

    if (isUnchanged(this._chaff, next)) return;

    this._chaff = next;
    writeChaff(this);
  }

  /**
   * Change what `fire()` lets go.
   * @param program What to change
   */
  updateProgram(program: Partial<Program>) {
    if (isUnchanged(this._program, program)) return;

    this._program = { ...this._program, ...program };
  }

  /**
   * Change how the aircraft moves through the air.
   * @param flight What to change
   */
  updateFlight(flight: Partial<CountermeasuresFlight>) {
    if (isUnchanged(this._flight, flight)) return;

    this._flight = { ...this._flight, ...flight };
  }

  /**
   * Change some of the day and keep the rest.
   * @param air What to change
   */
  updateAir(air: Partial<CountermeasuresAir>) {
    if (isUnchanged(this._air, air)) return;

    this._air = { ...this._air, ...air };
    writeAir(this);
  }

  /**
   * Change some of the look and keep the rest.
   * @param look What to change
   */
  updateLook(look: Partial<CountermeasuresLook>) {
    if (isUnchanged(this._look, look)) return;

    this._look = { ...this._look, ...look };
    writeLook(this);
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

    for (const gone of this._smoke.splice(
      0,
      Math.max(this._smoke.length - next.flares, 0),
    )) {
      gone.flare = null;
    }

    this._burning = this._burning.filter((flare) => flare.smoke.flare);
    this._clouds.splice(0, Math.max(this._clouds.length - next.chaff, 0));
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
    const dispensers = this._airframe.dispensers.length;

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

    return releases.length;
  }

  /**
   * Let one cartridge go now.
   * @param dispenser Which dispenser, by index. By default the next in turn
   * @param payload A flare, or chaff
   */
  release(dispenser?: number, payload: Payload = "flare") {
    const count = this._airframe.dispensers.length;

    if (count === 0) return;

    const index = dispenser ?? this._nextDispenser;

    this._queue.unshift({
      timeSeconds: this.now(),
      dispenser: index % count,
      payload,
    });
    this._nextDispenser = (index + 1) % count;
  }

  /**
   * The clock now, between frames: a press long after the last frame, in a
   * tab that has stopped drawing, leaves when it was pressed
   * @returns Seconds on the countermeasures' clock
   */
  protected now(): number {
    return this._lastMilliseconds >= 0
      ? this._timeSeconds +
          ((performance.now() - this._lastMilliseconds) / 1000) * this.timeScale
      : this._timeSeconds;
  }

  /** Cancel what the programs have still to let go */
  stop() {
    this._queue = [];
  }

  /** Put every flare out, clear the smoke and chaff, and what is to leave */
  clear() {
    this._queue = [];
    this._burning = [];
    this._smoke = [];
    this._clouds = [];
    this._drift.set(0, 0, 0);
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

    for (const light of this._lights) {
      light.removeFromParent();
      light.dispose();
    }

    this._lights = [];
  }
}
