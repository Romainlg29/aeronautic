import {
  canonicalFrame,
  chromaticityRgb,
  createGlareUniforms,
  densityRatio,
  EffectTimer,
  extinction,
  glareScattered,
  isUnchanged,
  pickSettings,
  planckian,
  StatefulEffect,
  takeSettings,
  type Extinction,
  type Flight,
  type GlareUniforms,
} from "@aeronautic/core";
import { Group, Matrix4, PointLight, Vector3 } from "three";
import { createGunMeshes, createGunGeometries } from "./gunMeshes";
import type { GunMesh, LineMesh } from "./gunMeshes";
import {
  resolveGunfireQuality,
  type GunfireFrame,
  type GunfireOptions,
  type GunfireQuality,
  type GunfireQualityName,
  type GunfireState,
  type Muzzle,
  type StopRound,
} from "./gunfireOptions";
import {
  defaultGunfireSettings,
  type GunfireSettings,
} from "./gunfireSettings";
import {
  createFiringMuzzle,
  createSmokeLength,
  createTracer,
  Pool,
  type FiringMuzzle,
} from "./shots";

type Color = readonly [number, number, number];

const DEFAULT_MUZZLES: readonly Muzzle[] = [{ at: [1.45, 0.4, -3.2] }];

/**
 * One aircraft's guns: the flash at each muzzle, the tracers and the smoke.
 *
 * Add `gunfire.group` to the aircraft's model, then `start()` and `stop()`, or
 * `burst(rounds)`. It needs three's `WebGPURenderer` (either backend). Every
 * default is a visual estimate, not a real gun's number.
 * @example
 * ```tsx
 * import { Gunfire } from "@aeronautic/gunfire";
 * import { Group } from "three";
 *
 * const jet = new Group();
 * const gunfire = new Gunfire({ muzzles: [{ at: [1.4, 0.4, -3] }] });
 *
 * jet.add(gunfire.group);
 * gunfire.burst(50);
 * ```
 */
export class Gunfire extends StatefulEffect<GunfireState> {
  /** Goes in the aircraft */
  readonly group = new Group();

  /** The tracers' and the flashes' mesh */
  readonly light: LineMesh;

  /** Their glare's mesh */
  readonly glare: GunMesh;

  /** The smoke's mesh */
  readonly smoke: LineMesh;

  /** How fast its clock runs, one being real time, over `effectClock`'s */
  timeScale = 1;

  /** The flight read every frame. null flies only the settings */
  flight: Flight | null;

  /** Says which rounds hit something. null stops none */
  stopRound: StopRound | null;

  protected _settings: GunfireSettings = {};
  protected _state: GunfireState = {
    firing: false,
    tracers: 0,
    smoking: false,
  };
  protected _frameOptions: GunfireFrame = {};
  protected _lights: PointLight[] = [];

  /** The settings with their defaults, and what the flight says over them. @internal */
  _values: Required<GunfireSettings> = defaultGunfireSettings();
  /** @internal */
  _quality: GunfireQuality;
  /** @internal */
  _guns: FiringMuzzle[];
  /** @internal */
  readonly _tracers = new Pool(createTracer);
  /** The rounds between them, flown unseen while `stopRound` is given. @internal */
  readonly _dark = new Pool(createTracer);
  /** @internal */
  readonly _smoke = new Pool(createSmokeLength);

  /** @internal */
  readonly _glareUniforms: GlareUniforms = createGlareUniforms();
  /** @internal */
  _extinction: Extinction = extinction(23_000);
  /** @internal */
  _scattered = 0;
  /** @internal */
  _tracerColor: Color = [1, 1, 1];
  /** @internal */
  _flashColor: Color = [1, 1, 1];

  /** From the canonical frame to the group's. @internal */
  readonly _frame = new Matrix4();
  /** Where the group is in the world. @internal */
  readonly _origin = new Vector3();
  /** The aircraft's velocity through the air, world axes. @internal */
  readonly _velocity = new Vector3();
  /** How far the air has gone past the aircraft. @internal */
  readonly _drift = new Vector3();
  /** @internal */
  readonly _scratch = new Vector3();

  /** @internal */
  readonly _timer = new EffectTimer();
  /** From `filmRate`. @internal */
  _filmRate = 1;
  /** @internal */
  _frameNumber = -1;
  /** @internal */
  _readVersion = -1;

  constructor(options: GunfireOptions = {}) {
    super();
    this.group.name = "Gunfire";
    this.group.userData.gunfire = this;
    this.flight = options.flight ?? null;
    this.stopRound = options.stopRound ?? null;
    this._quality = resolveGunfireQuality(options.quality);
    this._guns = (options.muzzles ?? DEFAULT_MUZZLES).map((muzzle) =>
      createFiringMuzzle(muzzle),
    );

    const meshes = createGunMeshes(this, options.backdrop);

    this.light = meshes.light;
    this.glare = meshes.glare;
    this.smoke = meshes.smoke;
    this.group.add(this.smoke, this.light, this.glare);
    this.setFrame(options.frame ?? {});
    this.buildLights();
    this.setSettings(pickSettings(defaultGunfireSettings(), options));
  }

  /** The settings as given, to the constructor or `setSettings` */
  get settings(): Readonly<GunfireSettings> {
    return this._settings;
  }

  get state(): Readonly<GunfireState> {
    return this._state;
  }

  get quality(): Readonly<GunfireQuality> {
    return this._quality;
  }

  /** Where the rounds leave */
  get muzzles(): readonly Muzzle[] {
    return this._guns.map((gun) => gun.muzzle);
  }

  /** The aircraft's frame on the group, as last set */
  get frameOptions(): Readonly<GunfireFrame> {
    return this._frameOptions;
  }

  /**
   * Change the settings. It replaces them all: one left out goes back to its
   * default. To change one, spread the others:
   * `setSettings({ ...gunfire.settings, tracerEvery: 3 })`.
   * @param settings The settings
   */
  setSettings(settings: GunfireSettings) {
    const values = takeSettings(defaultGunfireSettings(), settings);

    this._settings = settings;
    this._values = values;
    this.timeScale = values.timeScale;
    this._scattered = glareScattered(values);
    this._glareUniforms.age.value = 1 + (values.ageYears / 62.5) ** 4;
    this._glareUniforms.pigmentation.value = values.pigmentation;
    this._flashColor = chromaticityRgb(
      planckian(values.flashTemperatureKelvin),
    );

    // At a luminance of one, so its brightness is only its candelas
    const [red, green, blue] = values.tracerColor;
    const luminance = Math.max(
      0.2126 * red + 0.7152 * green + 0.0722 * blue,
      1e-6,
    );

    this._tracerColor = [red / luminance, green / luminance, blue / luminance];

    for (const light of this._lights) light.color.setRGB(...this._flashColor);

    // What the flight gives wins again, from the next frame
    this._readVersion = -1;
    this._writeHaze();
  }

  /**
   * Move the aircraft's frame on the group.
   * @param frame Which ways are forward and up
   */
  setFrame(frame: GunfireFrame) {
    this._frameOptions = frame;
    this._frame.copy(canonicalFrame(frame));
  }

  /**
   * Change how much is drawn.
   * @param quality A preset's name, or the fields, over `high`
   */
  setQuality(quality?: GunfireQualityName | Partial<GunfireQuality>) {
    const next = resolveGunfireQuality(quality);

    if (isUnchanged(this._quality, next)) return;

    this._quality = next;
    while (this._tracers.count > next.tracers) this._tracers.release(0);
    while (this._smoke.count > next.smoke) this._smoke.release(0);
    for (const gun of this._guns) gun.smoke = null;
    this.buildGeometries();
    this.buildLights();
  }

  /**
   * Add a muzzle.
   * @param muzzle Where it is, and which way it fires
   * @returns How to take it off
   */
  addMuzzle(muzzle: Muzzle): () => void {
    const gun = createFiringMuzzle(muzzle);

    this._guns = [...this._guns, gun];
    this.buildGeometries();

    return () => {
      this._guns = this._guns.filter((other) => other !== gun);
    };
  }

  /** Hold the trigger: every muzzle fires until `stop()` */
  start() {
    this.burst(Infinity);
  }

  /**
   * Fire so many rounds from each muzzle.
   * @param rounds How many
   */
  burst(rounds: number) {
    const interval = 60 / Math.max(this._values.roundsPerMinute, 1);

    for (const [index, gun] of this._guns.entries()) {
      // Already firing, it keeps its time: pressing twice fires no faster
      if (gun.rounds <= 0) {
        gun.nextSeconds = Math.max(
          gun.nextSeconds,
          this._timer.timeSeconds + (index / this._guns.length) * interval,
        );
      }

      gun.rounds = Math.max(rounds, 0);
    }

    this._report();
  }

  /** Let the trigger go. What is in the air stays in it */
  stop() {
    this.burst(0);
  }

  /** Stop, and take the tracers and the smoke out of the air */
  clear() {
    for (const gun of this._guns) {
      gun.smoke = null;
      gun.flashEndSeconds = 0;
      gun.flashShare = 0;
    }

    this._tracers.count = 0;
    this._dark.count = 0;
    this._smoke.count = 0;
    this._drift.set(0, 0, 0);
    this.stop();
  }

  /** Free the GPU resources and three's lights. It cannot be used afterwards */
  dispose() {
    this.clear();
    this.group.removeFromParent();

    // Out of a volume pass's scene too, if they were put there
    for (const mesh of [this.light, this.glare, this.smoke]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }

    this.dropLights();
  }

  /** The air's extinction, for the altitude and the visibility. @internal */
  _writeHaze() {
    const { visibilityMeters, altitudeMeters } = this._values;

    this._extinction = extinction(
      visibilityMeters,
      densityRatio(altitudeMeters),
    );
  }

  /**
   * Put three's lights in the flashes.
   * @hot
   * @internal
   */
  _placeLights() {
    const { flashCandelas, flashLengthMeters, exposure } = this._values;

    for (let index = 0; index < this._lights.length; index++) {
      const light = this._lights[index];

      if (index >= this._guns.length) {
        light.intensity = 0;
        continue;
      }

      const gun = this._guns[index];

      // Off the skin, or it would light only what it touches
      light.position
        .copy(gun.position)
        .addScaledVector(gun.aim, flashLengthMeters / 2)
        .add(this._origin);
      this.group.worldToLocal(light.position);
      light.intensity = flashCandelas * gun.flashShare * exposure;
    }
  }

  /** Say what the guns are doing, when it is not what was last said. @internal */
  _report() {
    const firing = this._guns.some((gun) => gun.rounds > 0);
    const tracers = this._tracers.count;
    const smoking = this._smoke.count > 0;
    const { _state: last } = this;

    if (
      last.firing === firing &&
      last.tracers === tracers &&
      last.smoking === smoking
    ) {
      return;
    }

    this._state = { firing, tracers, smoking };
    this._notify();
  }

  protected buildGeometries() {
    const next = createGunGeometries(this._quality, this._guns.length);

    for (const name of ["light", "glare", "smoke"] as const) {
      this[name].geometry.dispose();
      this[name].geometry = next[name] as LineMesh["geometry"];
    }
  }

  /** A fixed pool: a light added or hidden recompiles every material */
  protected buildLights() {
    this.dropLights();

    for (let index = 0; index < this._quality.lights; index++) {
      const light = new PointLight(0xffffff, 0);

      light.name = "GunfireLight";
      light.color.setRGB(...this._flashColor);
      this._lights.push(light);
      this.group.add(light);
    }
  }

  protected dropLights() {
    for (const light of this._lights) {
      light.removeFromParent();
      light.dispose();
    }

    this._lights = [];
  }
}
