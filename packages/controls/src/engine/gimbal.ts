import { Group, Vector3, type Object3D } from "three";
import type { Airframe } from "../Airframe";
import { insertPivot, intoFrame } from "../hinges";
import type { ControlSurface, SurfaceSide } from "../surfaceTypes";
import type {
  AirframeEngineOptions,
  Vectoring,
  VectoringLimit,
} from "./engineOptions";
import type { EngineParts } from "./engineParts";

/** How far a gimbal put in by code turns, unless told */
const DEFAULT_VECTORING_DEGREES = 10;

/**
 * An engine's gimbal, whichever put it there.
 * @internal
 */
export type Gimbal = {
  vectoring: Vectoring;
  pitch: readonly ControlSurface[];
  yaw: readonly ControlSurface[];

  /** Where its plume goes */
  anchor: Object3D | null;

  /** What was put in by code, to take out again */
  added: { pivot: Object3D; names: readonly string[] } | null;
};

type Caps = { pitch?: number; yaw?: number };

/** A limit, capped either way by a number of degrees */
const limitOf = (
  part: ControlSurface | undefined,
  capDegrees = Infinity,
): VectoringLimit | null =>
  part
    ? {
        min: Math.max(part.min, -Math.abs(capDegrees)),
        max: Math.min(part.max, Math.abs(capDegrees)),
      }
    : null;

/** Each axis of a gimbal put in by code */
const AXES = {
  // Up, so a positive turn swings the exhaust, aft, to the right
  yaw: {
    kind: "nozzleYaw",
    suffix: "Gimbal_Yaw",
    axis: [0, 1, 0],
    positive: "exit_right",
  },

  // To the right, so a positive one swings it down
  pitch: {
    kind: "nozzlePitch",
    suffix: "Gimbal_Pitch",
    axis: [0, 0, -1],
    positive: "exit_down",
  },
} as const;

/** One axis of a gimbal, put in round a mount at the exhaust */
const addAxis = (
  rig: Airframe,
  mount: Object3D,
  exhaust: Object3D,
  {
    axis: key,
    side,
    limit,
  }: {
    axis: keyof typeof AXES;
    side: SurfaceSide;
    limit: VectoringLimit;
  },
): ControlSurface => {
  const { kind, suffix, axis, positive } = AXES[key];
  const toWorld = intoFrame(rig.root, rig.frame).invert();
  const node = insertPivot(
    mount,
    new Vector3().setFromMatrixPosition(exhaust.matrixWorld),
    new Vector3().fromArray(axis).transformDirection(toWorld),
  );
  const part: ControlSurface = {
    name: `${exhaust.name}_${suffix}`,
    kind,
    node,
    motion: "rotation",
    unit: "deg",
    scale: Math.PI / 180,
    min: limit.min,
    max: limit.max,
    rest: 0,
    side,
    group: "gimbal",
    positive,
    foundBy: "virtual",
    extras: { limit_shape: "ellipse" },
    basePosition: node.position.clone(),
    baseQuaternion: node.quaternion.clone(),
  };

  rig.addSurface(part);

  return part;
};

/** A gimbal put in at the exhaust, for a model with none */
const addGimbal = (
  rig: Airframe,
  exhaust: Object3D,
  side: SurfaceSide,
  caps: Caps,
): Gimbal => {
  const limitFor = (capDegrees = DEFAULT_VECTORING_DEGREES) => ({
    min: -Math.abs(capDegrees),
    max: Math.abs(capDegrees),
  });
  const limits = { pitch: limitFor(caps.pitch), yaw: limitFor(caps.yaw) };
  const mount = new Group();

  mount.name = `${exhaust.name}_Mount`;
  exhaust.add(mount);

  const yaw = addAxis(rig, mount, exhaust, {
    axis: "yaw",
    side,
    limit: limits.yaw,
  });
  const pitch = addAxis(rig, mount, exhaust, {
    axis: "pitch",
    side,
    limit: limits.pitch,
  });

  return {
    vectoring: { ...limits, shape: "ellipse", gimbal: "virtual" },
    pitch: [pitch],
    yaw: [yaw],
    anchor: mount,
    added: { pivot: yaw.node, names: [yaw.name, pitch.name] },
  };
};

/**
 * What an engine's nozzle can do, from the model's parts, or a gimbal put in
 * for a model with none if it is asked to vector.
 * @param rig The rig
 * @param parts The engine's parts
 * @param options How it is driven
 * @returns Its gimbal
 * @internal
 */
export const resolveGimbal = (
  rig: Airframe,
  parts: EngineParts,
  { side, vectoring }: AirframeEngineOptions,
): Gimbal => {
  const { pitch, yaw, exhaust, anchor } = parts;
  const rigged = [...pitch, ...yaw];
  const caps = typeof vectoring === "object" ? vectoring : {};
  const isRigged = rigged.length > 0;

  if (!isRigged && vectoring !== undefined && vectoring !== false && exhaust) {
    return addGimbal(rig, exhaust, side ?? anchor?.side ?? "centre", caps);
  }

  const isRound = rigged.some((part) => part.extras.limit_shape === "ellipse");

  return {
    vectoring: {
      pitch: limitOf(pitch[0], caps.pitch),
      yaw: limitOf(yaw[0], caps.yaw),
      shape: isRound ? "ellipse" : "box",
      gimbal: isRigged ? "model" : null,
    },
    pitch,
    yaw,
    anchor: exhaust,
    added: null,
  };
};
