import type { CaptureFrame } from "@aeronautic/core";
import type { Vector3, Quaternion, Object3D } from "three";

// Finding what moves on a model
// See docs/design/controls.md

/**
 * What a moving part is, for the mixer to know what drives it.
 */
export type SurfaceKind =
  | "aileron"
  | "elevator"
  | "elevon"
  | "stabilator"
  | "canard"
  | "rudder"
  | "flap"
  | "leadingEdgeFlap"
  | "airbrake"
  | "spoiler"
  | "dragRudder"
  | "nozzlePitch"
  | "nozzleYaw"
  | "nozzlePetal"
  | "gear"
  | "gearDoor"
  | "gearLever"
  | "stickPitch"
  | "stickRoll"
  | "pedal"
  | "throttleLever"
  | "other";

/**
 * Which side of the aircraft a part is on.
 */
export type SurfaceSide = "left" | "right" | "centre";

/**
 * One moving part.
 *
 * Its value is in its own unit: degrees for a rotation, metres for a
 * translation, a share for a `normalized` lever. Positive is the way
 * `positive` says.
 */
export type ControlSurface = {
  /** The node's name, as the model has it */
  readonly name: string;

  readonly kind: SurfaceKind;

  /** The node that moves: the `CTRL_` node, or the pivot put in above a mesh */
  readonly node: Object3D;

  /** Turned about, or slid along, the node's local X */
  readonly motion: "rotation" | "translation";

  /** `deg`, `m` or `normalized` */
  readonly unit: string;

  /** Radians or metres per unit */
  readonly scale: number;

  readonly min: number;
  readonly max: number;

  /** The value it is posed at when found */
  readonly rest: number;

  readonly side: SurfaceSide;

  /** The rig's group, as `elevons` or `gear_doors`, or the kind's name */
  readonly group: string;

  /** What a positive value does, as `trailing_edge_down` */
  readonly positive: string;

  /** How it was found: from the rig, by its name, or added by code */
  readonly foundBy: "rig" | "name" | "virtual";

  /** Anything else the rig's extras gave it, as `ab_detent` */
  readonly extras: Readonly<Record<string, unknown>>;

  /** The pose at zero, which values are measured from */
  readonly basePosition: Vector3;
  readonly baseQuaternion: Quaternion;
};

/**
 * How `findSurfaces` looks.
 */
export type FindSurfacesOptions = CaptureFrame & {
  /** Read `CTRL_` nodes' extras. On by default */
  rig?: boolean;

  /**
   * Find surfaces by their names when there is no rig for them, fitting a
   * hinge and putting a pivot in. On by default. It changes the scene graph
   */
  names?: boolean;

  /** Only consider nodes this keeps */
  filter?: (node: Object3D) => boolean;
};
