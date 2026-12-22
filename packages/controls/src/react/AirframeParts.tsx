import { devWarn } from "@aeronautic/core";
import { useRef, useState, useLayoutEffect, type FC } from "react";
import type { Airframe } from "../Airframe";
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
import { useParentAirframe } from "./airframeStore";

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
 * @param part The component's name, for its errors
 * @param install Adds it to a rig
 * @param props Its props, read in place
 * @param key What makes it take other parts. Its filter does too
 * @returns The drive, once added
 */
const useDrive = <Props extends object>(
  part: string,
  install: (airframe: Airframe, props: Props) => ControlDrive,
  props: Props,
  key: string,
): ControlDrive | null => {
  const airframe = useParentAirframe(part);
  const live = useLive(props);
  const { filter } = props as { filter?: unknown };
  const [drive, setDrive] = useState<ControlDrive | null>(null);

  useLayoutEffect(() => {
    const added = install(airframe, live);

    setDrive(added);

    const asked = (live as { parts?: readonly string[] }).parts;

    if (asked !== undefined && asked.length > 0 && added.parts.length === 0) {
      devWarn(
        `drive:${asked.join(",")}`,
        `No part of the model is named ${asked.map((name) => `"${name}"`).join(" or ")}. ` +
          `Its parts are: ${airframe.surfaces.map((part) => part.name).join(", ") || "none"}.`,
      );
    }

    return () => {
      setDrive(null);
      added.dispose();
    };
    // The selection by value
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [airframe, key, filter]);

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
  name: string,
  install: (airframe: Airframe, options: Props) => ControlDrive,
): FC<Props> => {
  const Part: FC<Props> = (props) => {
    useDrive(name, install, props, selectionKey(props));

    return null;
  };

  return Part;
};

/** Ailerons, with the stick's roll. `from` gives a share of throw */
export const AirframeAilerons = partComponent<PartOptions>(
  "AirframeAilerons",
  ailerons,
);

/** Elevators, with the stick's pitch. `from` gives a share of throw */
export const AirframeElevators = partComponent<PartOptions>(
  "AirframeElevators",
  elevators,
);

/** Elevons, pitching and rolling. `from` gives a share of throw */
export const AirframeElevons = partComponent<TailOptions>(
  "AirframeElevons",
  elevons,
);

/** All-moving tailplanes, pitching and rolling. `from` gives a share of throw */
export const AirframeStabilators = partComponent<TailOptions>(
  "AirframeStabilators",
  stabilators,
);

/** Canards, with the stick's pitch. `from` gives a share of throw */
export const AirframeCanards = partComponent<PartOptions>(
  "AirframeCanards",
  canards,
);

/** Rudders, with the pedals. `from` gives a share of throw */
export const AirframeRudders = partComponent<PartOptions>(
  "AirframeRudders",
  rudders,
);

/** Trailing-edge flaps. `from` gives a share of travel */
export const AirframeFlaps = partComponent<PartOptions>("AirframeFlaps", flaps);

/** Leading-edge flaps, with the angle of attack. `from` gives degrees */
export const AirframeLeadingEdgeFlaps = partComponent<LeadingEdgeFlapOptions>(
  "AirframeLeadingEdgeFlaps",
  leadingEdgeFlaps,
);

/** Air brakes. `from` gives a share of travel */
export const AirframeAirbrakes = partComponent<PartOptions>(
  "AirframeAirbrakes",
  airbrakes,
);

/** Spoilers, with the air brake. `from` gives a share of travel */
export const AirframeSpoilers = partComponent<PartOptions>(
  "AirframeSpoilers",
  spoilers,
);

/** Split drag rudders, braking and yawing. `from` gives a share of travel */
export const AirframeDragRudders = partComponent<PartOptions>(
  "AirframeDragRudders",
  dragRudders,
);

/** The stick, the pedals and the throttle lever */
export const AirframeCockpit = partComponent<CockpitOptions>(
  "AirframeCockpit",
  cockpit,
);

/**
 * The landing gear: legs, doors and lever, or the model's retraction clip.
 * `from` gives how far down, 0 to 1.
 * @param props How it is driven
 * @returns Nothing
 * @example
 * ```tsx
 * import { Airframe, AirframeGear } from "@aeronautic/controls/react";
 * import type { Object3D } from "three";
 *
 * export const Jet = ({ model }: { model: Object3D }) => (
 *   <Airframe object={model}>
 *     <AirframeGear />
 *   </Airframe>
 * );
 * ```
 */
export const AirframeGear: FC<GearOptions> = (props) => {
  useDrive(
    "AirframeGear",
    gear,
    props,
    JSON.stringify([props.side, String(props.clip)]),
  );

  return null;
};

/**
 * Drive any parts from the flight. `from` gives the part's value in its
 * unit.
 * @param props Which parts, and where each should be
 * @returns Nothing
 * @example
 * ```tsx
 * import { Airframe, AirframeDrive } from "@aeronautic/controls/react";
 * import type { Object3D } from "three";
 *
 * export const Jet = ({ model }: { model: Object3D }) => (
 *   <Airframe object={model}>
 *     <AirframeDrive parts={["Radar_Dish"]} from={() => 0.5} />
 *   </Airframe>
 * );
 * ```
 */
export const AirframeDrive: FC<DriveOptions> = (props) => {
  useDrive(
    "AirframeDrive",
    (airframe, options: DriveOptions) => airframe.drive(options),
    props,
    selectionKey(props),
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
 * import { Airframe, AirframeClip } from "@aeronautic/controls/react";
 * import type { Object3D } from "three";
 *
 * export const Jet = ({ model }: { model: Object3D }) => (
 *   <Airframe object={model}>
 *     <AirframeClip clip="Canopy" from={() => 0} />
 *   </Airframe>
 * );
 * ```
 */
export const AirframeClip: FC<ClipDriveOptions> = (props) => {
  useDrive(
    "AirframeClip",
    (airframe, options: ClipDriveOptions) => airframe.driveClip(options),
    props,
    JSON.stringify([String(props.clip), props.side]),
  );

  return null;
};
