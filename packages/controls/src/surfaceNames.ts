import type { SurfaceKind, SurfaceSide } from "./surfaceTypes";

// The kinds, by name. First match wins, so the specific before the general:
// a drag rudder is not a rudder, an elevon not an elevator, a leading-edge
// flap not a flap
const KIND_NAMES: [RegExp, SurfaceKind][] = [
  [/nozzle.*pitch/i, "nozzlePitch"],
  [/nozzle.*yaw/i, "nozzleYaw"],
  [/nozzle.*(petal|flap)|petal/i, "nozzlePetal"],
  [/drag.?rudder|split.?rudder|deceleron|clamshell/i, "dragRudder"],
  [/elevon/i, "elevon"],
  [/stabilator|taileron|all.?moving/i, "stabilator"],
  [/canard|foreplane/i, "canard"],
  [/aileron|flaperon/i, "aileron"],
  [/elevator/i, "elevator"],
  [/rudder/i, "rudder"],
  [/le.?flap|leading.?edge.?flap|lef(_|\b)|slat/i, "leadingEdgeFlap"],
  [/flap/i, "flap"],
  [/air.?brake|speed.?brake/i, "airbrake"],
  [/spoiler/i, "spoiler"],
  [/wheel|steer|tyre|tire/i, "other"],
  [/gear.*door|door.*gear/i, "gearDoor"],
  [/lever.*gear|gear.*lever/i, "gearLever"],
  [/gear(?!.*(wheel|steer))/i, "gear"],
  [/stick.*pitch/i, "stickPitch"],
  [/stick.*roll/i, "stickRoll"],
  [/pedal/i, "pedal"],
  [/throttle(?!.*(btn|button|hat|grip))/i, "throttleLever"],
];

// Kinds a model with no rig is searched for by name: the ones whose hinge can
// be fitted to a flat panel
/** @internal */
export const NAMED_KINDS = new Set<SurfaceKind>([
  "aileron",
  "elevator",
  "elevon",
  "stabilator",
  "canard",
  "rudder",
  "flap",
  "leadingEdgeFlap",
  "airbrake",
  "spoiler",
  "dragRudder",
]);

// Fixed structure named after what moves in it: an air brake's well, a
// flap's track, a rudder's actuator fairing
/** @internal */
export const FIXED_NAMES =
  /well|bay|recess|cavity|seal|fairing|housing|track|actuator|mount|hinge|pod|light|antenna/i;

// What a positive value does for a part found by name
/** @internal */
export const NAMED_POSITIVE: Partial<Record<SurfaceKind, string>> = {
  rudder: "trailing_edge_right",
  leadingEdgeFlap: "leading_edge_down",
  airbrake: "open",
  spoiler: "open",
  dragRudder: "open",
};

// The limits of a part found by name, in degrees
/** @internal */
export const NAMED_LIMITS: Partial<Record<SurfaceKind, [number, number]>> = {
  aileron: [-25, 25],
  elevator: [-25, 25],
  elevon: [-30, 30],
  stabilator: [-25, 25],
  canard: [-25, 25],
  rudder: [-30, 30],
  flap: [0, 40],
  leadingEdgeFlap: [-3, 25],
  airbrake: [0, 60],
  spoiler: [0, 60],
  dragRudder: [0, 50],
};

/**
 * What kind of part a name is.
 * @param name The node's name, and its rig group if it has one
 * @returns The kind, or `other`
 * @example
 * ```tsx
 * import { surfaceKind } from "@aeronautic/controls";
 *
 * surfaceKind("Elevon_L"); // "elevon"
 * ```
 */
export const surfaceKind = (name: string): SurfaceKind => {
  for (const [pattern, kind] of KIND_NAMES) {
    if (pattern.test(name)) {
      return kind;
    }
  }

  return "other";
};

/**
 * Which side a name says a part is on.
 * @param name The node's name
 * @returns The side, or null when the name doesn't say
 * @example
 * ```tsx
 * import { nameSide } from "@aeronautic/controls";
 *
 * nameSide("Elevon_L"); // "left"
 * ```
 */
export const nameSide = (name: string): SurfaceSide | null => {
  if (/(^|[^a-z])(l|left|port)([^a-z]|$)/i.test(name)) return "left";
  if (/(^|[^a-z])(r|right|starboard|stbd)([^a-z]|$)/i.test(name)) {
    return "right";
  }

  if (/(^|[^a-z])(c|centre|center)([^a-z]|$)/i.test(name)) return "centre";

  return null;
};
