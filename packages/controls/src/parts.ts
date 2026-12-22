import type { FlightValues } from "@aeronautic/core";
import { deflect, dragRudderShare, leverShare, rollSense, travel } from "./mix";
import type { ControlDrive, DriveSelect } from "./driveOptions";
import type { ControlRig } from "./ControlRig";
import type { ControlSurface, SurfaceKind, SurfaceSide } from "./surfaceTypes";

// The parts of an aircraft, each a drive of its own
// See docs/design/controls.md

/**
 * Where a part should be for a flight, in the terms of the part it drives.
 * null leaves it where it was going.
 */
export type PartFrom = (
  values: Readonly<FlightValues>,
  part: ControlSurface,
) => number | null;

/**
 * How a part is driven. With neither `parts` nor `group`, it takes every part
 * of its kind.
 */
export type PartOptions = Omit<DriveSelect, "kinds"> & {
  /** Where each part should be, in the terms the part says */
  from?: PartFrom;

  /** In the part's unit a second, over the rig's rate for its kind */
  rate?: number;

  /** Called in the frame a part moves, with its value in its unit */
  onMove?: (value: number, part: ControlSurface) => void;
};

/** What a kind of part does when not told */
type PartDefaults = {
  /** The kinds it takes when not told which parts */
  kinds: readonly SurfaceKind[];

  /** The command when `from` is not given */
  from: PartFrom;

  /** From the command to the part's value */
  value: (part: ControlSurface, command: number) => number;
};

/**
 * Drive parts of some kinds, mapping a command in the part's terms to its
 * value.
 * @param rig The rig
 * @param options How it is driven, read as it is
 * @param defaults What it does when not told
 * @returns The drive
 */
const install = (
  rig: ControlRig,
  options: PartOptions,
  defaults: PartDefaults,
): ControlDrive => {
  const isTold = options.parts !== undefined || options.group !== undefined;

  return rig.drive({
    parts: options.parts,
    group: options.group,
    kinds: isTold ? undefined : defaults.kinds,
    side: options.side,
    filter: options.filter,
    from: (values, part) => {
      const command = (options.from ?? defaults.from)(values, part);

      return command === null ? null : defaults.value(part, command);
    },
    get rate() {
      return options.rate;
    },
    get onMove() {
      return options.onMove;
    },
  });
};

/**
 * Several drives as one.
 * @param drives The drives
 * @returns One that refreshes and disposes of them all
 * @example
 * ```tsx
 * import { ControlRig, combineDrives, elevators, rudders } from "@aeronautic/controls";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const rig = new ControlRig(model);
 *
 * combineDrives([elevators(rig), rudders(rig)]);
 * ```
 */
export const combineDrives = (
  drives: readonly ControlDrive[],
): ControlDrive => ({
  get parts() {
    return drives.flatMap((drive) => drive.parts);
  },
  refresh: () => {
    for (const drive of drives) drive.refresh();
  },
  dispose: () => {
    for (const drive of drives) drive.dispose();
  },
});

/**
 * Ailerons, with the stick's roll. `from` gives a share of throw, positive
 * trailing edge down.
 * @param rig The rig
 * @param options How they are driven
 * @returns The drive
 * @example
 * ```tsx
 * import { ControlRig, ailerons } from "@aeronautic/controls";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const rig = new ControlRig(model);
 *
 * ailerons(rig);
 * ```
 */
export const ailerons = (rig: ControlRig, options: PartOptions = {}) =>
  install(rig, options, {
    kinds: ["aileron"],
    from: (values, part) => values.roll * rollSense(part),
    value: deflect,
  });

/**
 * Elevators, with the stick's pitch: aft, trailing edges up. `from` gives a
 * share of throw, positive trailing edge down.
 * @param rig The rig
 * @param options How they are driven
 * @returns The drive
 * @example
 * ```tsx
 * import { ControlRig, elevators } from "@aeronautic/controls";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const rig = new ControlRig(model);
 *
 * elevators(rig);
 * ```
 */
export const elevators = (rig: ControlRig, options: PartOptions = {}) =>
  install(rig, options, {
    kinds: ["elevator"],
    from: (values) => -values.pitch,
    value: deflect,
  });

/**
 * How a pitch and roll surface shares its throw.
 */
export type TailOptions = PartOptions & {
  /** How much of its throw is pitch; the rest is roll. 0.6 by default */
  pitchShare?: number;
};

/**
 * A surface that pitches and rolls, as an elevon or a stabilator.
 * @param rig The rig
 * @param kind Its kind
 * @param options How it is driven
 * @returns The drive
 */
const pitchAndRoll = (
  rig: ControlRig,
  kind: SurfaceKind,
  options: TailOptions,
) =>
  install(rig, options, {
    kinds: [kind],
    from: (values, part) => {
      const share = options.pitchShare ?? 0.6;

      return (
        -values.pitch * share + values.roll * rollSense(part) * (1 - share)
      );
    },
    value: deflect,
  });

/**
 * Elevons, pitching and rolling together. `from` gives a share of throw,
 * positive trailing edge down.
 * @param rig The rig
 * @param options How they are driven, and how much of their throw is pitch
 * @returns The drive
 * @example
 * ```tsx
 * import { ControlRig, elevons } from "@aeronautic/controls";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const rig = new ControlRig(model);
 *
 * elevons(rig);
 * ```
 */
export const elevons = (rig: ControlRig, options: TailOptions = {}) =>
  pitchAndRoll(rig, "elevon", options);

/**
 * All-moving tailplanes, pitching and rolling together. `from` gives a share
 * of throw, positive trailing edge down.
 * @param rig The rig
 * @param options How they are driven, and how much of their throw is pitch
 * @returns The drive
 * @example
 * ```tsx
 * import { ControlRig, stabilators } from "@aeronautic/controls";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const rig = new ControlRig(model);
 *
 * stabilators(rig);
 * ```
 */
export const stabilators = (rig: ControlRig, options: TailOptions = {}) =>
  pitchAndRoll(rig, "stabilator", options);

/**
 * Canards, with the stick's pitch: aft, trailing edges down. `from` gives a
 * share of throw, positive trailing edge down.
 * @param rig The rig
 * @param options How they are driven
 * @returns The drive
 * @example
 * ```tsx
 * import { ControlRig, canards } from "@aeronautic/controls";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const rig = new ControlRig(model);
 *
 * canards(rig);
 * ```
 */
export const canards = (rig: ControlRig, options: PartOptions = {}) =>
  install(rig, options, {
    kinds: ["canard"],
    from: (values) => values.pitch,
    value: deflect,
  });

/**
 * Rudders, with the pedals. `from` gives a share of throw, positive trailing
 * edge right.
 * @param rig The rig
 * @param options How they are driven
 * @returns The drive
 * @example
 * ```tsx
 * import { ControlRig, rudders } from "@aeronautic/controls";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const rig = new ControlRig(model);
 *
 * rudders(rig);
 * ```
 */
export const rudders = (rig: ControlRig, options: PartOptions = {}) =>
  install(rig, options, {
    kinds: ["rudder"],
    from: (values) => values.yaw,
    value: deflect,
  });

/**
 * Trailing-edge flaps, with the flap lever. `from` gives a share of travel.
 * @param rig The rig
 * @param options How they are driven
 * @returns The drive
 * @example
 * ```tsx
 * import { ControlRig, flaps } from "@aeronautic/controls";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const rig = new ControlRig(model);
 *
 * flaps(rig);
 * ```
 */
export const flaps = (rig: ControlRig, options: PartOptions = {}) =>
  install(rig, options, {
    kinds: ["flap"],
    from: (values) => values.flaps,
    value: travel,
  });

/**
 * How the leading-edge flaps follow the angle of attack.
 */
export type LeadingEdgeFlapOptions = PartOptions & {
  /** Where they start to droop, in degrees of angle of attack. 2 by default */
  startDegrees?: number;

  /** Degrees down per degree of angle of attack past it. 1.4 by default */
  perDegree?: number;
};

/**
 * Leading-edge flaps, drooping with the angle of attack and with the flaps.
 * `from` gives degrees, positive leading edge down.
 * @param rig The rig
 * @param options How they are driven
 * @returns The drive
 * @example
 * ```tsx
 * import { ControlRig, leadingEdgeFlaps } from "@aeronautic/controls";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const rig = new ControlRig(model);
 *
 * leadingEdgeFlaps(rig);
 * ```
 */
export const leadingEdgeFlaps = (
  rig: ControlRig,
  options: LeadingEdgeFlapOptions = {},
) =>
  install(rig, options, {
    kinds: ["leadingEdgeFlap"],
    from: (values, part) => {
      const alpha = (values.angleOfAttackRadians * 180) / Math.PI;
      const scheduled =
        Math.max(alpha - (options.startDegrees ?? 2), 0) *
        (options.perDegree ?? 1.4);

      return scheduled + values.flaps * Math.max(part.max, 0);
    },
    value: (_unused, degrees) => degrees,
  });

/**
 * Air brakes, with the speed brake switch. `from` gives a share of travel.
 * @param rig The rig
 * @param options How they are driven
 * @returns The drive
 * @example
 * ```tsx
 * import { ControlRig, airbrakes } from "@aeronautic/controls";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const rig = new ControlRig(model);
 *
 * airbrakes(rig);
 * ```
 */
export const airbrakes = (rig: ControlRig, options: PartOptions = {}) =>
  install(rig, options, {
    kinds: ["airbrake"],
    from: (values) => values.airbrake,
    value: travel,
  });

/**
 * Spoilers, raised with the air brake. `from` gives a share of travel.
 * @param rig The rig
 * @param options How they are driven
 * @returns The drive
 * @example
 * ```tsx
 * import { ControlRig, spoilers } from "@aeronautic/controls";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const rig = new ControlRig(model);
 *
 * spoilers(rig);
 * ```
 */
export const spoilers = (rig: ControlRig, options: PartOptions = {}) =>
  install(rig, options, {
    kinds: ["spoiler"],
    from: (values) => values.airbrake,
    value: travel,
  });

/**
 * Split drag rudders: open together as a brake, and the one on the side the
 * nose should go to opens alone to yaw it. `from` gives a share of travel.
 * @param rig The rig
 * @param options How they are driven
 * @returns The drive
 * @example
 * ```tsx
 * import { ControlRig, dragRudders } from "@aeronautic/controls";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const rig = new ControlRig(model);
 *
 * dragRudders(rig);
 * ```
 */
export const dragRudders = (rig: ControlRig, options: PartOptions = {}) =>
  install(rig, options, {
    kinds: ["dragRudder"],
    from: (values, part) => dragRudderShare(part, values),
    value: travel,
  });

/**
 * How the landing gear is driven.
 */
export type GearOptions = {
  /** Only the gear on this side */
  side?: SurfaceSide;

  /** How far down it should be, 0 up to 1 down. The flight's `gear` by default */
  from?: (values: Readonly<FlightValues>) => number;

  /** In the parts' unit a second, over the rig's rates */
  rate?: number;

  /** Called in the frame a part moves */
  onMove?: (value: number, part: ControlSurface) => void;

  /**
   * The model's retraction clip, scrubbed rather than the legs driven one by
   * one. By default a clip named for the gear and `retract`, `stow` or `up`.
   * false drives the parts
   */
  clip?: string | RegExp | false;
};

const RETRACTS = /retract|stow|up/;
const GEAR_CLIP = /gear.*(retract|stow|up)|(retract|stow|up).*gear/i;

/**
 * The landing gear: legs, doors and the lever, or the model's retraction
 * clip with the parts it moves.
 * @param rig The rig
 * @param options How it is driven
 * @returns The drive
 * @example
 * ```tsx
 * import { ControlRig, gear } from "@aeronautic/controls";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const rig = new ControlRig(model);
 *
 * gear(rig);
 * ```
 */
export const gear = (rig: ControlRig, options: GearOptions = {}) => {
  const down = (values: Readonly<FlightValues>) =>
    Math.min(Math.max(options.from ? options.from(values) : values.gear, 0), 1);

  const shared = {
    side: options.side,
    get rate() {
      return options.rate;
    },
    get onMove() {
      return options.onMove;
    },
  };

  const drives = [
    rig.drive({
      ...shared,
      kinds: ["gear"],
      from: (values, part) =>
        RETRACTS.test(part.positive) ? travel(part, 1 - down(values)) : null,
    }),
    // Open down to the pose they were authored in, shut once it is up
    rig.drive({
      ...shared,
      kinds: ["gearDoor"],
      from: (values, part) => down(values) * part.rest,
    }),
    rig.drive({
      ...shared,
      kinds: ["gearLever"],
      from: (values, part) =>
        travel(
          part,
          RETRACTS.test(part.positive) ? 1 - down(values) : down(values),
        ),
    }),
  ];

  if (options.clip !== false) {
    drives.push(
      rig.driveClip({
        clip: options.clip ?? GEAR_CLIP,
        side: options.side,
        from: (values) => 1 - down(values),
      }),
    );
  }

  return combineDrives(drives);
};

/**
 * How the cockpit is driven.
 */
export type CockpitOptions = PartOptions & {
  /** The throttle the lever shows. The flight's by default */
  throttle?: (values: Readonly<FlightValues>) => number;
};

/**
 * The cockpit: the stick, the pedals and the throttle lever past its reheat
 * detent, at its `ab_detent` extra or 0.85. `from` gives a share of throw for
 * the stick and the pedals, a share of travel for the lever.
 * @param rig The rig
 * @param options How it is driven
 * @returns The drive
 * @example
 * ```tsx
 * import { ControlRig, cockpit } from "@aeronautic/controls";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const rig = new ControlRig(model);
 *
 * cockpit(rig);
 * ```
 */
export const cockpit = (rig: ControlRig, options: CockpitOptions = {}) =>
  install(rig, options, {
    kinds: ["stickPitch", "stickRoll", "pedal", "throttleLever"],
    from: (values, part) => {
      if (part.kind === "stickPitch") return values.pitch;
      if (part.kind === "stickRoll") return values.roll;

      // Right pedal forward for a yaw right
      if (part.kind === "pedal") {
        return part.side === "left" ? -values.yaw : values.yaw;
      }

      return leverShare(
        part,
        options.throttle ? options.throttle(values) : values.throttle,
      );
    },
    value: (part, command) =>
      part.kind === "throttleLever"
        ? travel(part, command)
        : deflect(part, command),
  });
