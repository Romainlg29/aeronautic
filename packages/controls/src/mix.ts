import type { FlightValues } from "@aeronautic/core";
import type { ControlSurface, SurfaceKind } from "./surfaceTypes";

// From the pilot's controls to where every part should be
// See docs/design/controls.md

/**
 * How the controls are shared out.
 */
export type ControlMixing = {
  /** How much of an elevon's or a stabilator's throw is pitch; the rest is roll */
  elevonPitch: number;

  /** Leading-edge flaps: degrees down per degree of angle of attack past `leadingEdgeFlapStartDegrees` */
  leadingEdgeFlapPerAlpha: number;
  leadingEdgeFlapStartDegrees: number;

  /** Thrust vectoring, from the stick and the pedals. On by default */
  thrustVectoring: boolean;

  /**
   * How open the nozzle petals are, 0 to 1, at idle, at military power and
   * at full reheat: open at idle, closed down at military, wide in reheat
   */
  nozzleIdle: number;
  nozzleMilitary: number;
  nozzleReheat: number;
};

/**
 * How open a nozzle's petals are, 0 to 1, at idle, at military power and at
 * full reheat.
 */
export type NozzleSchedule = Pick<
  ControlMixing,
  "nozzleIdle" | "nozzleMilitary" | "nozzleReheat"
>;

/**
 * The mixing a fighter flies with.
 * @returns The defaults
 * @example
 * ```tsx
 * import { defaultControlMixing } from "@aeronautic/controls";
 *
 * const mixing = { ...defaultControlMixing(), nozzleIdle: 0.6 };
 *
 * console.log(mixing);
 * ```
 */
export const defaultControlMixing = (): ControlMixing => ({
  elevonPitch: 0.6,
  leadingEdgeFlapPerAlpha: 1.4,
  leadingEdgeFlapStartDegrees: 2,
  thrustVectoring: true,
  nozzleIdle: 0.45,
  nozzleMilitary: 0,
  nozzleReheat: 1,
});

const DEGREES_PER_RADIAN = 180 / Math.PI;

// Where the throttle's dry range ends and its reheat range does
const MILITARY = 1;
const FULL_REHEAT = 1.1;

/** The lever's share of travel at military power, unless its model says */
const DEFAULT_DETENT = 0.85;

// For the parts driven about zero, a rig that calls the other way positive:
// its values are turned round so it still moves the right way
const OPPOSITE: ReadonlyMap<SurfaceKind, RegExp> = new Map([
  ["aileron", /trailing_edge_up/],
  ["elevator", /trailing_edge_up/],
  ["elevon", /trailing_edge_up/],
  ["stabilator", /trailing_edge_up/],
  ["canard", /trailing_edge_up/],
  ["rudder", /trailing_edge_left/],
  ["nozzlePitch", /exit_up/],
  ["nozzleYaw", /exit_left/],
  ["stickPitch", /forward|nose_down/],
  ["stickRoll", /left/],
]);

/**
 * Which way a part's values run against its kind's: -1 for a rig that calls
 * the other way positive, as `trailing_edge_up` on an elevon.
 * @param surface The part
 * @returns 1 or -1
 * @example
 * ```tsx
 * import { type ControlSurface, senseOf } from "@aeronautic/controls";
 *
 * declare const surface: ControlSurface;
 *
 * const degrees = 10 * senseOf(surface);
 *
 * console.log(degrees);
 * ```
 */
export const senseOf = (surface: ControlSurface): number =>
  OPPOSITE.get(surface.kind)?.test(surface.positive) === true ? -1 : 1;

/**
 * A part's value for a share of its throw either side of zero, in its kind's
 * positive sense: trailing edge down, trailing edge right, exhaust down or
 * right.
 * @param surface The part
 * @param share -1 to 1
 * @returns The value: the share of `max` one way, of `-min` the other
 * @example
 * ```tsx
 * import { type ControlSurface, poseSurface, deflect } from "@aeronautic/controls";
 *
 * declare const surface: ControlSurface;
 *
 * poseSurface(surface, deflect(surface, 0.5));
 * ```
 */
export const deflect = (surface: ControlSurface, share: number): number => {
  const wanted = Math.max(-1, Math.min(1, share)) * senseOf(surface);

  return wanted >= 0
    ? wanted * Math.max(surface.max, 0)
    : -wanted * Math.min(surface.min, 0);
};

/**
 * A part's value for a share of its travel from its least to its most.
 * @param surface The part
 * @param share 0 to 1
 * @returns The value
 * @example
 * ```tsx
 * import { type ControlSurface, poseSurface, travel } from "@aeronautic/controls";
 *
 * declare const surface: ControlSurface;
 *
 * poseSurface(surface, travel(surface, 1));
 * ```
 */
export const travel = (surface: ControlSurface, share: number): number =>
  surface.min + (surface.max - surface.min) * Math.min(Math.max(share, 0), 1);

const ROLL_SENSE = { left: 1, right: -1, centre: 0 } as const;

/**
 * Which way a roll right moves a part: 1 on the left wing, whose trailing
 * edges go down to lift it, -1 on the right, 0 on the centre line.
 * @param surface The part
 * @returns 1, -1 or 0
 * @example
 * ```tsx
 * import { type ControlSurface, poseSurface, deflect, rollSense } from "@aeronautic/controls";
 *
 * declare const surface: ControlSurface;
 *
 * poseSurface(surface, deflect(surface, 0.5 * rollSense(surface)));
 * ```
 */
export const rollSense = (surface: ControlSurface): number =>
  ROLL_SENSE[surface.side];

/**
 * How open a nozzle is at a throttle.
 * @param throttle 0 to 1.1
 * @param mixing The schedule
 * @returns 0 to 1
 * @example
 * ```tsx
 * import { nozzleOpening, defaultControlMixing } from "@aeronautic/controls";
 *
 * nozzleOpening(1.1, defaultControlMixing()); // 1, full reheat
 * ```
 */
export const nozzleOpening = (
  throttle: number,
  mixing: NozzleSchedule,
): number => {
  if (throttle <= MILITARY) {
    const share = Math.max(throttle, 0) / MILITARY;

    return (
      mixing.nozzleIdle + (mixing.nozzleMilitary - mixing.nozzleIdle) * share
    );
  }

  const share = Math.min((throttle - MILITARY) / (FULL_REHEAT - MILITARY), 1);

  return (
    mixing.nozzleMilitary +
    (mixing.nozzleReheat - mixing.nozzleMilitary) * share
  );
};

/**
 * Where the throttle lever sits for a throttle, past its reheat detent above
 * military power.
 * @param throttle 0 to 1.1
 * @param detent The lever's share of travel at military power
 * @returns 0 to 1
 * @example
 * ```tsx
 * import { throttleLever } from "@aeronautic/controls";
 *
 * throttleLever(1, 0.85); // 0.85, at the detent
 * ```
 */
export const throttleLever = (throttle: number, detent: number): number =>
  throttle <= MILITARY
    ? Math.max(throttle, 0) * detent
    : detent +
      Math.min((throttle - MILITARY) / (FULL_REHEAT - MILITARY), 1) *
        (1 - detent);

/**
 * How open a split drag rudder is: together as a brake, and the side the nose
 * should go to alone to yaw it.
 * @param surface The part
 * @param flight The flight's values
 * @returns 0 to 1
 * @internal
 */
export const dragRudderShare = (
  { side }: ControlSurface,
  { yaw, airbrake }: Readonly<FlightValues>,
): number => Math.min(airbrake + Math.max(-yaw * ROLL_SENSE[side], 0), 1);

/**
 * Where a throttle lever sits, past the detent its `ab_detent` extra gives.
 * @param surface The lever
 * @param throttle 0 to 1.1
 * @returns 0 to 1
 * @internal
 */
export const leverShare = (
  { extras }: ControlSurface,
  throttle: number,
): number =>
  throttleLever(
    throttle,
    typeof extras.ab_detent === "number" ? extras.ab_detent : DEFAULT_DETENT,
  );

/** What a kind of part does for a flight */
type Mixer = (
  surface: ControlSurface,
  flight: Readonly<FlightValues>,
  mixing: ControlMixing,
) => number | null;

const mixElevon: Mixer = (surface, { pitch, roll }, { elevonPitch }) =>
  deflect(
    surface,
    -pitch * elevonPitch + roll * rollSense(surface) * (1 - elevonPitch),
  );

const mixLeadingEdge: Mixer = (surface, flight, mixing) => {
  const scheduled =
    Math.max(
      flight.angleOfAttackRadians * DEGREES_PER_RADIAN -
        mixing.leadingEdgeFlapStartDegrees,
      0,
    ) * mixing.leadingEdgeFlapPerAlpha;
  const value = scheduled + flight.flaps * Math.max(surface.max, 0);

  return Math.min(Math.max(value, surface.min), surface.max);
};

const mixBrake: Mixer = (surface, { airbrake }) => travel(surface, airbrake);

const mixGear: Mixer = (surface, { gear }) =>
  /retract|stow|up/.test(surface.positive) ? travel(surface, 1 - gear) : null;

const MIXERS: ReadonlyMap<SurfaceKind, Mixer> = new Map<SurfaceKind, Mixer>([
  [
    "aileron",
    (surface, { roll }) => deflect(surface, roll * rollSense(surface)),
  ],
  ["elevator", (surface, { pitch }) => deflect(surface, -pitch)],
  ["elevon", mixElevon],
  ["stabilator", mixElevon],
  ["canard", (surface, { pitch }) => deflect(surface, pitch)],
  ["rudder", (surface, { yaw }) => deflect(surface, yaw)],
  ["flap", (surface, { flaps }) => travel(surface, flaps)],
  ["leadingEdgeFlap", mixLeadingEdge],
  ["airbrake", mixBrake],
  ["spoiler", mixBrake],
  [
    "dragRudder",
    (surface, flight) => travel(surface, dragRudderShare(surface, flight)),
  ],

  // Nose up wants the exhaust up, pushing the tail down
  [
    "nozzlePitch",
    (surface, { pitch }, { thrustVectoring }) =>
      thrustVectoring ? -deflect(surface, pitch) : 0,
  ],

  // Nose right wants the exhaust right, pushing the tail left
  [
    "nozzleYaw",
    (surface, { yaw }, { thrustVectoring }) =>
      thrustVectoring ? deflect(surface, yaw) : 0,
  ],
  [
    "nozzlePetal",
    (surface, { throttle }, mixing) =>
      travel(surface, nozzleOpening(throttle, mixing)),
  ],
  ["gear", mixGear],
  ["gearLever", mixGear],

  // Open down to the rest pose it was authored in, shut once up
  ["gearDoor", (surface, { gear }) => gear * surface.rest],
  ["stickPitch", (surface, { pitch }) => deflect(surface, pitch)],
  ["stickRoll", (surface, { roll }) => deflect(surface, roll)],

  // Right pedal forward for a yaw right
  [
    "pedal",
    (surface, { yaw }) =>
      deflect(surface, surface.side === "left" ? -yaw : yaw),
  ],
  [
    "throttleLever",
    (surface, { throttle }) => travel(surface, leverShare(surface, throttle)),
  ],
]);

/**
 * Where a part should be, for a flight.
 * @param surface The part
 * @param flight The flight's values
 * @param mixing How the controls are shared out
 * @returns The value, in the part's unit, or null when the flight doesn't
 *   drive it
 * @example
 * ```tsx
 * import { Flight } from "@aeronautic/core";
 * import { type ControlSurface, mixSurface, defaultControlMixing, poseSurface } from "@aeronautic/controls";
 *
 * declare const surface: ControlSurface;
 *
 * const { values } = new Flight({ throttle: 1 });
 * const value = mixSurface(surface, values, defaultControlMixing());
 *
 * if (value !== null) poseSurface(surface, value);
 * ```
 */
export const mixSurface = (
  surface: ControlSurface,
  flight: Readonly<FlightValues>,
  mixing: ControlMixing,
): number | null => MIXERS.get(surface.kind)?.(surface, flight, mixing) ?? null;
