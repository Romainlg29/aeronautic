import type { FlightValues } from "@aeronautic/core";
import { Euler, Quaternion, type Object3D, Matrix4, Vector3 } from "three";
import type { AfterburnerBatch } from "./AfterburnerBatch";
import { scratchMatrix } from "./scratch";
import { worldElements } from "./batchLayout";
import { NozzleLight } from "./light/NozzleLight";
import { clampThrottle, AFTERBURNER_MAX_THROTTLE } from "./plumeProfile";
import {
  type AfterburnerSettings,
  type AfterburnerPresetName,
  type AfterburnerPreset,
  pickAfterburnerSettings,
  resolveAfterburnerParams,
} from "./presets";
import type { AfterburnerParams } from "./types";

/**
 * Where a nozzle is: following an object, or held at a fixed matrix.
 */
/**
 * Where a nozzle sits on what it follows, in that object's own frame.
 */
export type AfterburnerOffset = {
  /** Where the nozzle's exit is */
  position?: Vector3Like | readonly [number, number, number];

  /** How it is turned: the plume streams along the turned +Z */
  rotation?:
    | Euler
    | Quaternion
    | readonly [number, number, number]
    | readonly [number, number, number, number];

  /**
   * Or which way the plume streams, which is usually what is known. It wins
   * over `rotation`
   */
  direction?: Vector3Like | readonly [number, number, number];
};

/** @internal */
export type Vector3Like = { x: number; y: number; z: number };

/** Where a nozzle is, what engine it is, and how hard it runs. */
export type AfterburnerNozzleOptions = AfterburnerSettings & {
  /**
   * The plume leaves this object's origin along its local +Z, and follows it:
   * any mesh, group or bone, wherever it is in the scene
   */
  object?: Object3D;

  /** Or a world matrix, for a nozzle with no object of its own */
  matrix?: Matrix4;

  /** Where on the object (or on `matrix`) the nozzle sits. None: its origin */
  offset?: AfterburnerOffset;

  /** Which look to start from, under its settings. Defaults to the batch's */
  preset?: AfterburnerPresetName | AfterburnerPreset;

  /** How hard the engine runs: 0 to 1 dry, on to 1.1 at full reheat */
  throttle?: number;

  /**
   * Read the throttle from the batch's flight with this, each time the
   * flight changes, rather than run at what is written to it
   */
  throttleFrom?: ((values: Readonly<FlightValues>) => number) | null;
};

/**
 * One nozzle in a batch.
 * @example
 * ```tsx
 * import { AfterburnerBatch } from "@aeronautic/afterburner";
 *
 * const batch = new AfterburnerBatch();
 * const nozzle = batch.add({ offset: { position: [0, 0, 8] } });
 *
 * nozzle.throttle = 0.9;
 * nozzle.remove();
 * ```
 */
export class AfterburnerNozzle {
  /** @internal */
  _slot = -1;

  /** @internal */
  _batch: AfterburnerBatch | null;

  /** @internal */
  _params: AfterburnerParams;

  /** @internal What it was last tuned with, for `updateParams` to merge over */
  _settings: AfterburnerSettings;

  /** @internal The preset that was resolved under it */
  _preset: AfterburnerPresetName | AfterburnerPreset | undefined;

  /** @internal What was asked for */
  _throttle: number;

  /** @internal What is drawn, easing toward what was asked for */
  _drawn: number;

  /** @internal */
  readonly _seed: number;

  /** @internal The world matrix last written, to see when it moves */
  readonly _written = new Float64Array(16);

  /** @internal The world scale the static instance was written at */
  _scale = 1;

  /** @internal How far its plume is from the camera, for the draw order */
  _depth = 0;

  /** @internal How far its plume is drawn, and what that was worked out for */
  _reach = 0;
  _reachParams: AfterburnerParams | null = null;
  _reachDrawn = Number.NaN;
  _reachScale = Number.NaN;
  _reachProfile = -1;

  /** @internal The light its plume throws, and what that was worked out for */
  readonly _light = new NozzleLight();

  /** @internal The world matrix turned into the plume's own frame, +X down it */
  readonly _drawnFrame = new Float64Array(16);

  /** The object the plume follows, if any */
  object: Object3D | null;

  /**
   * Read the throttle from the batch's `flight` with this, each time the
   * flight changes, rather than run at what is written to `throttle`: the
   * flight's own throttle, or one engine's
   */
  throttleFrom: ((values: Readonly<FlightValues>) => number) | null;

  /** The world matrix, when there is no object */
  readonly matrix = new Matrix4();

  /**
   * Where the nozzle sits in the frame of what it follows. Write it directly
   * or through `setOffset`; either is picked up the next frame
   */
  readonly position = new Vector3();

  /** How it is turned in that frame; the plume streams along the turned +Z */
  readonly quaternion = new Quaternion();

  /** @internal The world matrix with the offset applied */
  readonly _world = new Matrix4();

  constructor(
    batch: AfterburnerBatch,
    options: AfterburnerNozzleOptions,
    seed: number,
  ) {
    this._batch = batch;
    this._seed = seed;
    this.object = options.object ?? null;
    this.throttleFrom = options.throttleFrom ?? null;
    this._throttle = clampThrottle(
      options.throttle ?? AFTERBURNER_MAX_THROTTLE,
    );
    this._drawn = this._throttle;
    this._settings = pickAfterburnerSettings(options);
    this._preset = options.preset;
    this._params = resolveAfterburnerParams(
      this._settings,
      options.preset ?? batch.preset,
    );

    if (options.matrix) {
      this.matrix.copy(options.matrix);
    }

    if (options.offset) {
      this.setOffset(options.offset);
    }

    // NaN, so the first frame always writes it
    this._written.fill(Number.NaN);
  }

  /**
   * How hard the engine is asked to run, 0 to 1.1. Cheap to write every frame.
   * The plume eases toward it over the batch's `responseSeconds`
   */
  get throttle(): number {
    return this._throttle;
  }

  set throttle(value: number) {
    const throttle = clampThrottle(value);

    if (throttle === this._throttle) {
      return;
    }

    this._throttle = throttle;

    if (!this._batch || this._batch.responseSeconds <= 0) {
      this._drawn = throttle;
      this._batch?._writeThrottle(this);
    }
  }

  /** The throttle the plume is drawn at, on its way to `throttle` */
  get drawnThrottle(): number {
    return this._drawn;
  }

  /** The settings as given, when it was added or to `setSettings` */
  get settings(): Readonly<AfterburnerSettings> {
    return this._settings;
  }

  /** What it is drawn with: the settings over the preset over the defaults */
  get state(): Readonly<AfterburnerParams> {
    return this._params;
  }

  /**
   * Retune the plume. It replaces every setting: one left out goes back to the
   * preset's. To change one, spread the others:
   * `setSettings({ ...nozzle.settings, exitMach: 1.8 })`.
   * @param settings The settings
   * @param preset Which look they are over. The batch's by default
   */
  setSettings(
    settings: AfterburnerSettings,
    preset:
      | AfterburnerPresetName
      | AfterburnerPreset
      | undefined = this._preset,
  ) {
    this._settings = pickAfterburnerSettings(settings);
    this._preset = preset;
    this._params = resolveAfterburnerParams(
      this._settings,
      preset ?? this._batch?.preset,
    );
    this._batch?._writeStatic(this);
  }

  /**
   * Follow an object, such as a mesh, group or bone, from wherever it is in
   * the scene. It need not be in the batch's scene graph's branch, only drawn.
   * @param object What to follow. null stops following, and the nozzle stays
   *   where it is in the world
   * @param offset Where on it the nozzle sits. Left out, the offset is kept
   * @returns The nozzle
   */
  attach(object: Object3D | null, offset?: AfterburnerOffset): this {
    if (object === null && this.object !== null) {
      // Hold the world pose it had, with the offset folded in
      this.matrix.copy(this.worldMatrix(scratchMatrix));
      this.position.set(0, 0, 0);
      this.quaternion.identity();
    }

    this.object = object;

    if (offset) {
      this.setOffset(offset);
    }

    return this;
  }

  /**
   * Move the nozzle on what it follows. Only the fields given change.
   * @param offset Where it sits, and how it is turned
   * @returns The nozzle
   */
  setOffset(offset: AfterburnerOffset): this {
    writeOffset(this, offset);

    return this;
  }

  /**
   * Point the plume, in the frame of what it follows.
   * @param direction Which way the exhaust streams; need not be unit length
   * @returns The nozzle
   */
  setDirection(
    direction: Vector3Like | readonly [number, number, number],
  ): this {
    writeOffset(this, { direction });

    return this;
  }

  /**
   * The world matrix the plume is drawn at: what it follows, then its offset.
   * Read off the object as the renderer last left it.
   * @param target Where to write it
   * @returns target
   */
  worldMatrix(target: Matrix4 = new Matrix4()): Matrix4 {
    return target.fromArray(worldElements(this));
  }

  /** Take the plume out of its batch */
  remove() {
    this._batch?.remove(this);
  }
}

const scratchEuler = new Euler();

const scratchDirection = new Vector3();

// The plume streams along a nozzle's local +Z, aft of an aircraft that flies
// along its -Z. The shader runs it down its own +X: `drawnElements` turns one
// into the other
const PLUME_AXIS = new Vector3(0, 0, 1);

/**
 * The world matrix a nozzle is at right now.
 *
 * The renderer has already updated every object in the scene by the time the
 * batch draws, so this reads it rather than updating it again.
 * @param nozzle The nozzle
 * @returns Its world matrix's elements
 */
/**
 * Write an offset into a position and a turn: a nozzle's, or a group's.
 * Only the fields given change.
 * @param target What holds them
 * @param target.position Where it sits
 * @param target.quaternion How it is turned
 * @param offset What to write
 * @internal
 */
export const writeOffset = (
  target: { position: Vector3; quaternion: Quaternion },
  offset: AfterburnerOffset,
) => {
  const { position, rotation, direction } = offset;

  if (position) {
    if (isTuple(position)) {
      target.position.fromArray(position);
    } else {
      target.position.set(position.x, position.y, position.z);
    }
  }

  if (direction) {
    const to = isTuple(direction)
      ? scratchDirection.fromArray(direction)
      : scratchDirection.set(direction.x, direction.y, direction.z);

    if (to.lengthSq() > 0) {
      target.quaternion.setFromUnitVectors(PLUME_AXIS, to.normalize());
    }
  } else if (rotation instanceof Quaternion) {
    target.quaternion.copy(rotation);
  } else if (rotation instanceof Euler) {
    target.quaternion.setFromEuler(rotation);
  } else if (rotation?.length === 4) {
    target.quaternion.fromArray(rotation);
  } else if (rotation) {
    target.quaternion.setFromEuler(scratchEuler.fromArray([...rotation]));
  }
};

/**
 * Whether a vector was given as an array.
 * @param value The vector
 * @returns Whether it is a tuple
 */
const isTuple = (
  value: Vector3Like | readonly number[],
): value is readonly [number, number, number] => Array.isArray(value);
