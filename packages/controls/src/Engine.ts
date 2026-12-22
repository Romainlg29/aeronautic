import type { FlightValues } from "@aeronautic/core";
import type { Object3D } from "three";
import type { ControlRig } from "./ControlRig";
import type { ControlClip, ControlDrive } from "./driveOptions";
import type { EngineOptions, Vectoring } from "./engine/engineOptions";
import { findEngineParts } from "./engine/engineParts";
import { resolveGimbal, type Gimbal } from "./engine/gimbal";
import { driveGimbal, driveNozzle, nozzleSense } from "./engine/nozzleDrives";
import {
  defaultControlMixing,
  nozzleOpening,
  type NozzleSchedule,
} from "./mix";
import { combineDrives } from "./parts";
import type { ControlSurface, SurfaceSide } from "./surfaceTypes";

export type {
  EngineOptions,
  Vectoring,
  VectoringLimit,
} from "./engine/engineOptions";
export { engineSides } from "./engine/engineParts";

/**
 * One engine on a rig: its nozzle opening with the throttle, its gimbal
 * turning with the stick and the pedals, and where its exhaust leaves.
 * @example
 * ```tsx
 * import { ControlRig, Engine } from "@aeronautic/controls";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const rig = new ControlRig(model);
 *
 * const engine = new Engine(rig, { side: "left" });
 *
 * console.log(engine);
 * ```
 */
export class Engine {
  readonly rig: ControlRig;

  /** Its side, or null for one that took every nozzle */
  readonly side: SurfaceSide | null;

  /**
   * Where its plume goes: the exhaust, or the mount inside the gimbal put in
   * by code, which turns with it
   */
  readonly anchor: Object3D | null;

  /** Its nozzle's parts */
  readonly parts: {
    readonly pitch: readonly ControlSurface[];
    readonly yaw: readonly ControlSurface[];
    readonly petals: readonly ControlSurface[];
  };

  /** The model's clip that opens its nozzle, if it has one */
  readonly clip: ControlClip | null;

  /** What its nozzle can do */
  readonly vectoring: Vectoring;

  /** Everything the model says of its gimbal and its exhaust, as `limit_shape` */
  readonly extras: Readonly<Record<string, unknown>>;

  /** Its throttle, as its options say: for an afterburner to follow */
  readonly throttle: (values: Readonly<FlightValues>) => number;

  protected readonly _options: EngineOptions;
  protected readonly _drive: ControlDrive;
  protected readonly _schedule: NozzleSchedule = defaultControlMixing();
  protected readonly _gimbal: Gimbal;
  protected readonly _stop: () => void;
  protected _pitchDegrees = 0;
  protected _yawDegrees = 0;
  protected _hasTurned = false;

  constructor(rig: ControlRig, options: EngineOptions = {}) {
    const parts = findEngineParts(rig, options);
    const gimbal = resolveGimbal(rig, parts, options);
    const { pitch, yaw } = gimbal;

    this.rig = rig;
    this._options = options;
    this._gimbal = gimbal;
    this.side = options.side ?? null;
    this.throttle = (values) =>
      options.throttle ? options.throttle(values) : values.throttle;
    this.anchor = gimbal.anchor;
    this.parts = { pitch, yaw, petals: parts.petals };
    this.vectoring = gimbal.vectoring;
    this.clip = parts.clip;
    this.extras = {
      ...parts.anchor?.extras,
      ...yaw[0]?.extras,
      ...pitch[0]?.extras,
    };
    this._drive = combineDrives([
      driveGimbal(rig, gimbal, options, (value, part) => {
        this.readTurn(value, part);
      }),
      ...driveNozzle(rig, parts, (values) => this.opening(values)),
    ]);

    // Once a frame however many of its parts moved
    this._stop = rig.onMoved(() => {
      if (!this._hasTurned) return;

      this._hasTurned = false;
      options.onVector?.(this._pitchDegrees, this._yawDegrees);
    });
  }

  /** Where the exhaust points now, up of straight aft, in degrees */
  get pitchDegrees(): number {
    return this._pitchDegrees;
  }

  /** Where the exhaust points now, right of straight aft, in degrees */
  get yawDegrees(): number {
    return this._yawDegrees;
  }

  /**
   * How open the nozzle should be.
   * @param values The flight's values
   * @returns 0 to 1
   */
  protected opening(values: Readonly<FlightValues>): number {
    const { _schedule: schedule } = this;
    const { nozzle } = this._options;

    schedule.nozzleIdle = nozzle?.nozzleIdle ?? 0.45;
    schedule.nozzleMilitary = nozzle?.nozzleMilitary ?? 0;
    schedule.nozzleReheat = nozzle?.nozzleReheat ?? 1;

    return nozzleOpening(this.throttle(values), schedule);
  }

  /** Keep where the first part of each axis points */
  protected readTurn(value: number, part: ControlSurface) {
    const { pitch, yaw } = this.parts;

    if (part === pitch[0]) this._pitchDegrees = -value * nozzleSense(part);
    else if (part === yaw[0]) this._yawDegrees = value * nozzleSense(part);
    else return;

    this._hasTurned = true;
  }

  /** Read its options again */
  refresh() {
    this._drive.refresh();
  }

  /** Stop driving it, and take out a gimbal put in by code */
  dispose() {
    this._stop();
    this._drive.dispose();

    const { added } = this._gimbal;

    if (!added) return;

    for (const name of added.names) this.rig.removeSurface(name);

    added.pivot.removeFromParent();
  }
}

/**
 * Drive an engine on a rig.
 * @param rig The rig
 * @param options Which engine, and how
 * @returns The engine
 * @example
 * ```tsx
 * import { ControlRig, addEngine } from "@aeronautic/controls";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const rig = new ControlRig(model);
 *
 * addEngine(rig, { side: "left" });
 * ```
 */
export const addEngine = (rig: ControlRig, options: EngineOptions = {}) =>
  new Engine(rig, options);
