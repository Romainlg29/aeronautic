import { devWarn } from "@aeronautic/core";
import { useRef, useState, useLayoutEffect, type FC } from "react";
import type { ControlRig } from "../ControlRig";
import type {
  ControlDrive,
  DriveOptions,
  ClipDriveOptions,
} from "../driveOptions";
import {
  type PartOptions,
  ailerons,
  elevators,
  type TailOptions,
  elevons,
  stabilators,
  canards,
  rudders,
  flaps,
  type LeadingEdgeFlapOptions,
  leadingEdgeFlaps,
  airbrakes,
  spoilers,
  dragRudders,
  type CockpitOptions,
  cockpit,
  type GearOptions,
  gear,
} from "../parts";
import { useAirframe } from "./Airframe";

/**
 * Props kept in one object for the life of a component, its fields brought
 * up to date each render, for a drive to read in place.
 * @param props This render's
 * @returns The same object each render
 * @internal
 */
export const useLive = <Value extends object>(props: Value): Value => {
  const live = useRef<Value>({ ...props });

  for (const key of Object.keys(live.current) as (keyof Value)[]) {
    if (!(key in props)) delete live.current[key];
  }

  Object.assign(live.current, props);

  return live.current;
};

/**
 * Which parts a selection takes, as a key that changes only when they do.
 * @param props The selection
 * @returns The key
 */
const selectionKey = (props: {
  parts?: readonly string[];
  group?: string;
  kinds?: readonly string[];
  side?: string;
}) => JSON.stringify([props.parts, props.group, props.kinds, props.side]);

/**
 * Add a drive while mounted, adding it again only when its parts change.
 * @param install Adds it to a rig
 * @param props Its props, read in place
 * @param key What makes it take other parts
 * @param filter Its filter, which does too
 * @returns The drive, once added
 */
const useDrive = <Props extends object>(
  install: (rig: ControlRig, props: Props) => ControlDrive,
  props: Props,
  key: string,
  filter?: unknown,
): ControlDrive | null => {
  const rig = useAirframe();
  const live = useLive(props);
  const [drive, setDrive] = useState<ControlDrive | null>(null);

  useLayoutEffect(() => {
    if (!rig) return;

    const added = install(rig, live);

    setDrive(added);

    const asked = (live as { parts?: readonly string[] }).parts;

    if (asked !== undefined && asked.length > 0 && added.parts.length === 0) {
      devWarn(
        `drive:${asked.join(",")}`,
        `No part of the model is named ${asked.map((name) => `"${name}"`).join(" or ")}. ` +
          `Its parts are: ${rig.surfaces.map((part) => part.name).join(", ") || "none"}.`,
      );
    }

    return () => {
      setDrive(null);
      added.dispose();
    };
    // The selection by value
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rig, key, filter]);

  // Any other change is read in place, at the next frame
  useLayoutEffect(() => {
    drive?.refresh();
  });

  return drive;
};

/**
 * Make a part's component.
 * @param install Adds the part's drive
 * @returns The component
 */
const partComponent = <Props extends PartOptions>(
  install: (rig: ControlRig, options: Props) => ControlDrive,
): FC<Props> => {
  const Part: FC<Props> = (props) => {
    useDrive(install, props, selectionKey(props), props.filter);

    return null;
  };

  return Part;
};

/** Ailerons, with the stick's roll. `from` gives a share of throw */
export const Ailerons = partComponent<PartOptions>(ailerons);

/** Elevators, with the stick's pitch. `from` gives a share of throw */
export const Elevators = partComponent<PartOptions>(elevators);

/** Elevons, pitching and rolling. `from` gives a share of throw */
export const Elevons = partComponent<TailOptions>(elevons);

/** All-moving tailplanes, pitching and rolling. `from` gives a share of throw */
export const Stabilators = partComponent<TailOptions>(stabilators);

/** Canards, with the stick's pitch. `from` gives a share of throw */
export const Canards = partComponent<PartOptions>(canards);

/** Rudders, with the pedals. `from` gives a share of throw */
export const Rudders = partComponent<PartOptions>(rudders);

/** Trailing-edge flaps. `from` gives a share of travel */
export const Flaps = partComponent<PartOptions>(flaps);

/** Leading-edge flaps, with the angle of attack. `from` gives degrees */
export const LeadingEdgeFlaps =
  partComponent<LeadingEdgeFlapOptions>(leadingEdgeFlaps);

/** Air brakes. `from` gives a share of travel */
export const Airbrakes = partComponent<PartOptions>(airbrakes);

/** Spoilers, with the air brake. `from` gives a share of travel */
export const Spoilers = partComponent<PartOptions>(spoilers);

/** Split drag rudders, braking and yawing. `from` gives a share of travel */
export const DragRudders = partComponent<PartOptions>(dragRudders);

/** The stick, the pedals and the throttle lever */
export const Cockpit = partComponent<CockpitOptions>(cockpit);

/**
 * The landing gear: legs, doors and lever, or the model's retraction clip.
 * `from` gives how far down, 0 to 1.
 * @param props How it is driven
 * @returns Nothing
 * @example
 * ```tsx
 * import { Airframe, Gear } from "@aeronautic/controls/react";
 * import type { Object3D } from "three";
 *
 * export const Jet = ({ model }: { model: Object3D }) => (
 *   <Airframe object={model}>
 *     <Gear />
 *   </Airframe>
 * );
 * ```
 */
export const Gear: FC<GearOptions> = (props) => {
  useDrive(gear, props, JSON.stringify([props.side, String(props.clip)]));

  return null;
};

/**
 * Drive any parts from the flight. `from` gives the part's value in its
 * unit.
 * @param props Which parts, and where each should be
 * @returns Nothing
 * @example
 * ```tsx
 * import { Airframe, Drive } from "@aeronautic/controls/react";
 * import type { Object3D } from "three";
 *
 * export const Jet = ({ model }: { model: Object3D }) => (
 *   <Airframe object={model}>
 *     <Drive parts={["Radar_Dish"]} from={() => 0.5} />
 *   </Airframe>
 * );
 * ```
 */
export const Drive: FC<DriveOptions> = (props) => {
  useDrive(
    (rig, options: DriveOptions) => rig.drive(options),
    props,
    selectionKey(props),
    props.filter,
  );

  return null;
};

/**
 * Scrub a model's clip from the flight, as `ANIM_Canopy_Open`. `from` gives
 * how far through it, 0 to 1.
 * @param props Which clip, and how far through
 * @returns Nothing
 * @example
 * ```tsx
 * import { Airframe, Clip } from "@aeronautic/controls/react";
 * import type { Object3D } from "three";
 *
 * export const Jet = ({ model }: { model: Object3D }) => (
 *   <Airframe object={model}>
 *     <Clip clip="Canopy" from={() => 0} />
 *   </Airframe>
 * );
 * ```
 */
export const Clip: FC<ClipDriveOptions> = (props) => {
  useDrive(
    (rig, options: ClipDriveOptions) => rig.driveClip(options),
    props,
    JSON.stringify([String(props.clip), props.side]),
  );

  return null;
};
