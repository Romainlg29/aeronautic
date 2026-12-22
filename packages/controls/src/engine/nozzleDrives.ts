import type { FlightValues } from "@aeronautic/core";
import type { Airframe } from "../Airframe";
import type { ControlDrive } from "../driveOptions";
import { senseOf, travel } from "../mix";
import type { ControlSurface } from "../surfaceTypes";
import type { AirframeEngineOptions, VectoringLimit } from "./engineOptions";
import type { EngineParts } from "./engineParts";
import type { Gimbal } from "./gimbal";

/** A value for a share, -1 to 1, of a limit either side of zero */
const within = (limit: VectoringLimit | null, share: number): number => {
  if (!limit) return 0;

  return share >= 0
    ? share * Math.max(limit.max, 0)
    : -share * Math.min(limit.min, 0);
};

/**
 * Which way a part's values run: one put in by code always as its kind.
 * @param part The part
 * @returns 1 or -1
 * @internal
 */
export const nozzleSense = (part: ControlSurface): number =>
  part.foundBy === "virtual" ? 1 : senseOf(part);

/**
 * How far the stick and the pedals ask one axis to turn, kept within one
 * round limit when the nozzle has one.
 * @param values The flight
 * @param axis Which
 * @param isRound Whether both axes share a limit
 * @param options Where the pitch and the yaw come from
 * @returns -1 to 1
 */
const aim = (
  values: Readonly<FlightValues>,
  axis: "pitch" | "yaw",
  isRound: boolean,
  options: AirframeEngineOptions,
): number => {
  if (options.vectoring === false) return 0;

  const pitch = options.pitch ? options.pitch(values) : values.pitch;
  const yaw = options.yaw ? options.yaw(values) : values.yaw;
  const length = isRound ? Math.max(Math.hypot(pitch, yaw), 1) : 1;
  const asked = axis === "pitch" ? pitch : yaw;

  return Math.min(Math.max(asked / length, -1), 1);
};

/**
 * Turn the gimbal with the stick and the pedals.
 * @param rig The rig
 * @param gimbal The gimbal
 * @param options How it is driven, read as it is
 * @param onMove Told of every part that turns
 * @returns The drive
 * @internal
 */
export const driveGimbal = (
  rig: Airframe,
  { vectoring, pitch, yaw }: Gimbal,
  options: AirframeEngineOptions,
  onMove: (value: number, part: ControlSurface) => void,
): ControlDrive => {
  const isRound = vectoring.shape === "ellipse";

  return rig.drive({
    parts: [...pitch, ...yaw].map((part) => part.name),

    // Nose up wants the exhaust up, pushing the tail down; nose right wants
    // it right, pushing the tail left
    from: (values, part) =>
      part.kind === "nozzlePitch"
        ? within(
            vectoring.pitch,
            -aim(values, "pitch", isRound, options) * nozzleSense(part),
          )
        : within(
            vectoring.yaw,
            aim(values, "yaw", isRound, options) * nozzleSense(part),
          ),
    get rate() {
      return options.rate;
    },
    onMove,
  });
};

/**
 * Open the nozzle, by its petals and by the model's clip.
 * @param rig The rig
 * @param parts The engine's parts
 * @param opening How open it should be, 0 to 1
 * @returns The drives
 * @internal
 */
export const driveNozzle = (
  rig: Airframe,
  { petals, clip }: EngineParts,
  opening: (values: Readonly<FlightValues>) => number,
): ControlDrive[] => {
  const drives = [
    rig.drive({
      parts: petals.map((part) => part.name),
      from: (values, part) => travel(part, opening(values)),
    }),
  ];

  return clip
    ? [...drives, rig.driveClip({ clip: clip.clip.name, from: opening })]
    : drives;
};
