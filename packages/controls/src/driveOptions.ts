import type { FlightValues } from "@aeronautic/core";
import type { AnimationClip, AnimationAction } from "three";
import {
  type SurfaceKind,
  type SurfaceSide,
  type ControlSurface,
} from "./surfaceTypes";
import { nameSide } from "./surfaceNames";

/**
 * Which parts a drive is for. With none of `parts`, `group` and `kinds`, it
 * is for every part; `side` and `filter` narrow any of them.
 */
export type DriveSelect = {
  /** The parts by name, as `CTRL_Rudder_L` */
  parts?: readonly string[];

  /** A rig group, as `elevons` */
  group?: string;

  /** Kinds of part, as `["aileron"]` */
  kinds?: readonly SurfaceKind[];

  side?: SurfaceSide;

  /** Keep only the parts this passes */
  filter?: (part: ControlSurface) => boolean;
};

/**
 * What a drive does. The object is read as it is whenever the flight changes
 * or `refresh` is called, so its functions may be swapped in place.
 */
export type DriveOptions = DriveSelect & {
  /**
   * Where a part should be for a flight, in its own unit, clamped to its
   * limits. null leaves it where it was going
   */
  from: (values: Readonly<FlightValues>, part: ControlSurface) => number | null;

  /** In the part's unit a second, over the rig's rate for its kind */
  rate?: number;

  /** Called in the frame a part moves, with where it now is */
  onMove?: (value: number, part: ControlSurface) => void;
};

/**
 * What drives a clip.
 */
export type ClipDriveOptions = {
  /** The clip, by name or by a pattern its name matches */
  clip: string | RegExp;

  /** Only the clips whose name says this side */
  side?: SurfaceSide;

  /** How far through the clip, 0 to 1. null leaves it where it was going */
  from: (values: Readonly<FlightValues>, clip: ControlClip) => number | null;

  /** Shares of the clip a second. By default it plays in the clip's time */
  rate?: number;

  /** Called in the frame a clip moves, with where it now is */
  onMove?: (position: number, clip: ControlClip) => void;
};

/**
 * A drive, once added.
 */
export type ControlDrive = {
  /** The parts it claimed, whether or not a more specific one won them */
  readonly parts: readonly ControlSurface[];

  /** Read its options again: their rate, and where they put each part */
  refresh(): void;

  /** Stop driving: its parts go to the next drive that claims them, or rest */
  dispose(): void;
};

/**
 * One clip, scrubbed rather than played.
 */
export type ControlClip = {
  readonly clip: AnimationClip;
  readonly action: AnimationAction;

  /** Where it is, 0 to 1 of the clip */
  position: number;
  target: number;

  /** Shares of the clip a second */
  rate: number;

  /** @internal What drives it */
  _drive: ClipEntry | null;

  /** @internal Set by hand, which wins over its drive */
  _manual: number | null;

  /** @internal The rate set by hand, over its drive's */
  _manualRate: number | undefined;

  /** @internal Not posed yet */
  _fresh: boolean;

  /** @internal The names of the nodes it moves */
  readonly _nodes: ReadonlySet<string>;
};

/** @internal */
export type DriveEntry = {
  readonly options: DriveOptions;
  readonly specificity: number;
  readonly order: number;
  parts: ControlSurface[];
};

/** @internal */
export type ClipEntry = {
  readonly options: ClipDriveOptions;
  readonly order: number;
};

/**
 * How specific a selection is: a part over a group over a kind, a side
 * breaking the tie.
 * @param select The selection
 * @returns Its rank
 * @internal
 */
export const specificity = (select: DriveSelect): number =>
  (select.parts ? 3 : select.group !== undefined ? 2 : select.kinds ? 1 : 0) +
  (select.side ? 0.5 : 0);

/**
 * Whether a selection takes a part.
 * @param select The selection
 * @param part The part
 * @returns Whether it does
 * @example
 * ```tsx
 * import { type ControlSurface, selects } from "@aeronautic/controls";
 *
 * declare const surface: ControlSurface;
 *
 * selects({ kinds: ["rudder"], side: "left" }, surface);
 * ```
 */
export const selects = (select: DriveSelect, part: ControlSurface): boolean => {
  if (select.parts && !select.parts.includes(part.name)) return false;
  if (select.group !== undefined && part.group !== select.group) return false;
  if (select.kinds && !select.kinds.includes(part.kind)) return false;
  if (select.side && part.side !== select.side) return false;

  const { filter: takes } = select;

  return takes?.(part) ?? true;
};

/**
 * Whether a clip is the one asked for.
 * @param channel The clip
 * @param options What was asked
 * @returns Whether it is
 * @internal
 */
export const clipMatches = (
  channel: ControlClip,
  options: ClipDriveOptions,
) => {
  const name = channel.clip.name;
  const named =
    typeof options.clip === "string"
      ? name === options.clip
      : options.clip.test(name);

  return named && (!options.side || nameSide(name) === options.side);
};

/**
 * The names of the nodes a clip moves.
 * @param clip The clip
 * @returns Their names
 * @internal
 */
export const clipNodes = (clip: AnimationClip): Set<string> =>
  new Set(
    clip.tracks.map((track) =>
      track.name.slice(0, track.name.lastIndexOf(".")),
    ),
  );

/** @internal */
export const clamp = (value: number, min: number, max: number) =>
  value < min ? min : value > max ? max : value;
