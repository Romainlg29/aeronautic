import type { Flight, CaptureFrame } from "@aeronautic/core";
import {
  type AnimationClip,
  type Object3D,
  AnimationMixer,
  LoopOnce,
} from "three";
import {
  type ControlClip,
  type DriveEntry,
  type ClipEntry,
  clipNodes,
  type DriveOptions,
  type ControlDrive,
  specificity,
  type ClipDriveOptions,
  clipMatches,
  clamp,
} from "./driveOptions";
import { assignDrives } from "./assignDrives";
import { retarget, step } from "./rigStep";
import {
  type SurfaceKind,
  type FindSurfacesOptions,
  type ControlSurface,
} from "./surfaceTypes";
import { type ControlAnchor, findAnchors } from "./anchors";
import { findSurfaces } from "./surfaces";
import { poseSurface } from "./poseSurface";

// The rig: every moving part on one model, and what drives each
// See docs/design/controls.md

/**
 * How fast each kind of part moves, in its unit a second: degrees, metres or
 * shares. Infinity follows at once.
 */
export type ControlRates = Record<SurfaceKind, number>;

/**
 * The rates of a fighter's actuators, and the pilot's hands for the cockpit.
 * @returns The defaults
 * @example
 * ```tsx
 * import { defaultControlRates } from "@aeronautic/controls";
 *
 * const slow = { ...defaultControlRates(), gear: 0.1 };
 *
 * console.log(slow);
 * ```
 */
export const defaultControlRates = (): ControlRates => ({
  aileron: 80,
  elevator: 60,
  elevon: 60,
  stabilator: 60,
  canard: 60,
  rudder: 80,
  flap: 10,
  leadingEdgeFlap: 30,
  airbrake: 40,
  spoiler: 80,
  dragRudder: 60,
  nozzlePitch: 40,
  nozzleYaw: 40,
  nozzlePetal: 20,
  gear: 30,
  gearDoor: 60,
  gearLever: Infinity,
  stickPitch: Infinity,
  stickRoll: Infinity,
  pedal: Infinity,
  throttleLever: Infinity,
  other: Infinity,
});

/**
 * How a rig is made.
 */
export type ControlRigOptions = FindSurfacesOptions & {
  /** The model's clips, scrubbed by `driveClip` or `setClip` */
  animations?: readonly AnimationClip[];

  /** The flight its drives read. null moves only what is set by hand */
  source?: Flight | null;

  /** How fast each kind moves, over the defaults */
  rates?: Partial<ControlRates>;

  /** Jump to the flight's pose on the first read, rather than move there. On by default */
  settle?: boolean;
};

/**
 * Every moving part of one model, and what drives each.
 *
 * Add drives with `drive`, or with the parts in `./parts`, then call `update`
 * once a frame; React's `<Airframe>` does it for you.
 * @example
 * ```tsx
 * import { Flight } from "@aeronautic/core";
 * import { ControlRig, ailerons, rudders } from "@aeronautic/controls";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const rig = new ControlRig(model, { source: new Flight({ throttle: 1 }) });
 *
 * ailerons(rig);
 * rudders(rig);
 * rig.update(1 / 60);
 * ```
 */
export class ControlRig {
  /** The model */
  readonly root: Object3D;

  /** Which way the model faces */
  readonly frame: CaptureFrame;

  /** Every point the model marks for an effect, with its extras */
  readonly anchors: readonly ControlAnchor[];

  /** Every clip, by name */
  readonly clips: ReadonlyMap<string, ControlClip>;

  /** The flight the drives read. null moves only what is set by hand */
  source: Flight | null;

  /** How fast each kind moves. Call `refresh` after changing it */
  readonly rates: ControlRates;

  /** @internal */
  readonly _surfaces: ControlSurface[];
  /** @internal */
  readonly _mixer: AnimationMixer | null;

  /** @internal */
  _value: number[] = [];
  /** @internal */
  _target: number[] = [];
  /** @internal */
  _rate: number[] = [];

  // Set by hand: wins over every drive
  /** @internal */
  _manual: (number | null)[] = [];

  // Moved by a driven clip, so no drive moves them
  /** @internal */
  _clipped: boolean[] = [];

  // The drive that won each part
  /** @internal */
  _driver: (DriveEntry | null)[] = [];

  /** @internal */
  readonly _byName = new Map<string, number>();
  /** @internal */
  readonly _drives: DriveEntry[] = [];
  /** @internal */
  readonly _clipDrives: ClipEntry[] = [];
  /** @internal */
  readonly _movedListeners: (() => void)[] = [];
  protected _order = 0;

  // The clips again, as an array, walked every frame without an iterator
  /** @internal */
  readonly _channels: ControlClip[];

  protected _readFrom: Flight | null = null;
  protected _readVersion = -1;
  protected _settle: boolean;
  /** @internal */
  _dirty = true;

  constructor(root: Object3D, options: ControlRigOptions = {}) {
    this.root = root;
    this.frame = { forward: options.forward, up: options.up };
    this.source = options.source ?? null;
    this._settle = options.settle ?? true;
    this.rates = { ...defaultControlRates(), ...options.rates };
    this._surfaces = findSurfaces(root, options);
    this.anchors = findAnchors(root, options);

    // The clips, scrubbed by hand: once, held at the end
    const clips = new Map<string, ControlClip>();
    const animations = options.animations ?? [];

    this._mixer = animations.length > 0 ? new AnimationMixer(root) : null;

    for (const clip of animations) {
      const action = this._mixer!.clipAction(clip);

      action.setLoop(LoopOnce, 1);
      action.clampWhenFinished = true;
      action.play();
      action.paused = true;

      // Not posed until something drives it: the model keeps its rest pose
      action.enabled = false;

      clips.set(clip.name, {
        clip,
        action,
        position: 0,
        target: 0,
        rate: 1 / Math.max(clip.duration, 1e-3),
        _drive: null,
        _manual: null,
        _manualRate: undefined,
        _fresh: true,
        _nodes: clipNodes(clip),
      });
    }

    this.clips = clips;
    this._channels = [...clips.values()];
    assignDrives(this);
  }

  /** Every part, in the order found, then those added */
  get surfaces(): readonly ControlSurface[] {
    return this._surfaces;
  }

  /**
   * One part, by its name.
   * @param name The node's name
   * @returns The part, if there is one
   */
  surface(name: string): ControlSurface | undefined {
    const index = this._byName.get(name);

    return index === undefined ? undefined : this._surfaces[index];
  }

  /**
   * One anchor, by its name.
   * @param name The node's name, as `FX_Exhaust_L`
   * @returns The anchor, if there is one
   */
  anchor(name: string): ControlAnchor | undefined {
    return this.anchors.find((anchor) => anchor.name === name);
  }

  /**
   * Where a part is now.
   * @param name The node's name
   * @returns Its value in its unit, or NaN if there is no such part
   */
  value(name: string): number {
    const index = this._byName.get(name);

    return index === undefined ? Number.NaN : this._value[index];
  }

  /**
   * Add a part the model doesn't have, as a pivot put in by code. It rests
   * where it is, and drives that select it move it.
   * @param surface The part
   */
  addSurface(surface: ControlSurface) {
    if (this._byName.has(surface.name)) {
      throw new Error(`A part named ${surface.name} is already on the rig`);
    }

    this._surfaces.push(surface);
    assignDrives(this);
  }

  /**
   * Take a part off the rig. Its node is left where it is.
   * @param name The node's name
   */
  removeSurface(name: string) {
    const index = this._byName.get(name);

    if (index === undefined) return;

    this._surfaces.splice(index, 1);
    assignDrives(this);
  }

  /**
   * Drive parts from the flight.
   * @param options Which parts, and where each should be
   * @returns The drive, to refresh or dispose of
   */
  drive(options: DriveOptions): ControlDrive {
    const entry: DriveEntry = {
      options,
      specificity: specificity(options),
      order: this._order++,
      parts: [],
    };

    this._drives.push(entry);
    assignDrives(this);

    return {
      get parts() {
        return entry.parts;
      },
      refresh: () => this.refresh(),
      dispose: () => {
        const at = this._drives.indexOf(entry);

        if (at < 0) return;

        this._drives.splice(at, 1);
        assignDrives(this);
      },
    };
  }

  /**
   * Scrub clips from the flight. A part a driven clip moves is left to it.
   * @param options Which clips, and how far through each should be
   * @returns The drive, to refresh or dispose of
   */
  driveClip(options: ClipDriveOptions): ControlDrive {
    const entry: ClipEntry = { options, order: this._order++ };

    this._clipDrives.push(entry);
    assignDrives(this);

    return {
      parts: this._surfaces.filter((part) =>
        this._channels.some(
          (channel) =>
            clipMatches(channel, options) && channel._nodes.has(part.name),
        ),
      ),
      refresh: () => this.refresh(),
      dispose: () => {
        const at = this._clipDrives.indexOf(entry);

        if (at < 0) return;

        this._clipDrives.splice(at, 1);
        assignDrives(this);
      },
    };
  }

  /**
   * Be told when anything moved, once a frame at most.
   * @param listener Called after the parts and clips are posed
   * @returns A function that stops it
   */
  onMoved(listener: () => void): () => void {
    this._movedListeners.push(listener);

    return () => {
      const at = this._movedListeners.indexOf(listener);

      if (at >= 0) this._movedListeners.splice(at, 1);
    };
  }

  /** Read every drive's options and the rates again */
  refresh() {
    const surfaces = this._surfaces;

    for (let index = 0; index < surfaces.length; index++) {
      this._rate[index] =
        this._driver[index]?.options.rate ?? this.rates[surfaces[index].kind];
    }

    for (const channel of this._channels) {
      channel.rate =
        channel._manualRate ??
        channel._drive?.options.rate ??
        1 / Math.max(channel.clip.duration, 1e-3);
    }

    this._dirty = true;
  }

  /**
   * Move one part by hand, over its drive. It still moves at its rate.
   * @param name The node's name
   * @param value In its unit, clamped to its limits. null gives it back
   */
  set(name: string, value: number | null) {
    const index = this._byName.get(name);

    if (index === undefined) return;

    const surface = this._surfaces[index];

    this._manual[index] =
      value === null ? null : clamp(value, surface.min, surface.max);
    this._dirty = true;
  }

  /**
   * Move every part of a group by hand, as a share of its travel: the
   * canopy, the bay doors, the ladder.
   * @param group A rig group, as `canopy`, or a kind, as `airbrake`
   * @param share 0 to 1, from its least to its most. null gives it back
   */
  setGroup(group: string, share: number | null) {
    const surfaces = this._surfaces;

    for (let index = 0; index < surfaces.length; index++) {
      const surface = surfaces[index];

      if (surface.group !== group && surface.kind !== group) continue;

      this._manual[index] =
        share === null
          ? null
          : surface.min + (surface.max - surface.min) * clamp(share, 0, 1);
    }

    this._dirty = true;
  }

  /**
   * Scrub a clip by hand, over whatever drives it.
   * @param name The clip's name, as `ANIM_Canopy_Open`
   * @param share 0 to 1 of the clip. null gives it back
   * @param rate Shares a second it moves at. Infinity jumps
   */
  setClip(name: string, share: number | null, rate?: number) {
    const channel = this.clips.get(name);

    if (!channel) return;

    channel._manual = share === null ? null : clamp(share, 0, 1);
    channel._manualRate = share === null ? undefined : rate;
    this.refresh();
  }

  /**
   * Move everything one frame on.
   * @param deltaSeconds How long the frame was, in seconds
   */
  update(deltaSeconds: number) {
    const source = this.source;
    const changed =
      source !== null &&
      (source !== this._readFrom || source.version !== this._readVersion);

    if (changed || this._dirty) {
      retarget(this);
    }

    const settle = changed && this._settle;

    if (changed) {
      this._readFrom = source;
      this._readVersion = source!.version;
      this._settle = false;
    }

    step(this, settle ? Infinity : deltaSeconds);
  }

  /**
   * Stop the clips, and put every part back as it was found: a rig made on
   * the model again, as a remount makes one on a cached model, would
   * otherwise take a part left over as its zero
   */
  dispose() {
    if (this._mixer) {
      this._mixer.stopAllAction();
      this._mixer.uncacheRoot(this.root);
    }

    for (const surface of this._surfaces) poseSurface(surface, 0);
  }
}
