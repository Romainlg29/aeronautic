import type { CaptureOptions } from "@aeronautic/core";
import type { MeasuredAirframe } from "@aeronautic/wing-vapor";
import type { Object3D } from "three";
import type {
  BodyShape,
  FinShape,
  ControlPanel,
  MovingSurface,
} from "./measure";
import type { CollisionShape } from "./collision/readCollisionShape";
import type { EngineSettings, Vec3, FlightLimits } from "./types";

// From a model and its engines to an aircraft that can be flown
// See docs/design/flight-model.md

/**
 * What a model's shape says, before it has a mass or an engine: plain
 * numbers, so it can be measured once and kept.
 */
export type AircraftShape = {
  wing: MeasuredAirframe;
  body: BodyShape;
  fins: FinShape | null;
  controls: ControlPanel[];
};

/**
 * One engine, as given.
 */
export type EngineInput = {
  /** What it is: the afterburner's params, resolved */
  settings: EngineSettings;

  /**
   * Where its exhaust leaves: a node of the model, or a point in the model's
   * frame, metres
   */
  at: Object3D | Vec3;

  /** How far its nozzle turns, radians: thrust vectoring. Fixed by default */
  vectoring?: { pitchRadians?: number; yawRadians?: number };

  /**
   * Its rated thrust standing at sea level, newtons: at full power, and dry.
   * Left out, the settings' own
   */
  maxThrustNewtons?: number;
  dryThrustNewtons?: number;
};

/**
 * One propeller, and the engine that turns it, as given.
 */
export type PropellerInput = {
  /** Its hub: a node of the model, or a point in the model's frame, metres */
  at: Object3D | Vec3;

  /** From the hub to a blade's tip, metres */
  radiusMeters: number;

  /** How many blades */
  blades: number;

  /** What the engine gives at most at sea level, watts */
  maxPowerWatts: number;

  /** How fast it turns then. 100 turns a minute are 10.5 */
  rotorSpeedRadiansPerSecond: number;

  /** How wide a blade is, metres. 0.15 of the radius by default */
  chordMeters?: number;

  /** How much less a blade's tip is pitched than its root. 0.45 by default */
  twistRadians?: number;

  /**
   * The blades' pitch at three quarters of the radius: a number is fixed, and
   * two are what a constant speed propeller's governor moves it between.
   * `[0.24, 0.85]` by default
   */
  bladePitchRadians?: number | readonly [finest: number, coarsest: number];

  /** Which way its top goes, seen from behind. `right` by default */
  turns?: "right" | "left";

  /** How high the engine keeps its sea level power, blown. 0 by default */
  ratedAltitudeMeters?: number;

  /** What it burns for its power: 7.6e-8 by default, a piston engine's */
  fuelKilogramsPerJoule?: number;
};

/**
 * One wheel, or a bogie of them, as given.
 */
export type WheelInput = {
  /**
   * The middle of its axle with the gear down: a node of the model, or a point
   * in the model's frame, metres. The aircraft stands with it there
   */
  at: Object3D | Vec3;

  /** By default a node's own size, or 0.38 m for a point */
  radiusMeters?: number;

  /** How far its leg and tire give between them, 0.3 m by default */
  travelMeters?: number;

  /**
   * How far the pedals steer it when slow: 60° by default for a wheel ahead of
   * the mass, and 0 for the others
   */
  steerRadians?: number;

  /** By default those behind the mass have one */
  hasBrake?: boolean;
};

/**
 * Everything about an aircraft its shape does not say.
 */
export type AircraftOptions = {
  /** All of it, its fuel too */
  massKilograms: number;

  /**
   * How much of the mass is fuel, a rocket's oxidiser too. The engines burn it
   * off and stop with it. Left out, they never run dry and nothing gets lighter
   */
  fuelKilograms?: number;

  /** Its engines. None for a glider */
  engines?: readonly EngineInput[];

  /** Its propellers, at most 4, all driven by the one throttle */
  propellers?: readonly PropellerInput[];

  /** What it rolls on, at most 8. Without any it can't stand on the ground */
  wheels?: readonly WheelInput[];

  /**
   * What of it touches the ground besides, from `readCollisionShape`: it then
   * lands on its belly and scrapes its tail and its wing tips. Its wheels are
   * used if `wheels` are left out. Without it, only the wheels touch
   */
  collision?: CollisionShape;

  /**
   * The centre of mass in the model's frame, metres. By default its origin,
   * or where a captured aircraft's was
   */
  centreOfMass?: Vec3;

  /**
   * Its moments of inertia: pitch, yaw and roll, kg m². By default from the
   * mass, the span and the length, at a jet fighter's radii of gyration
   */
  inertiaKilogramSquareMeters?: Vec3;

  /**
   * How sharp the wing's leading edge is, 0 to 1. 0.5 by default, a thin
   * fighter's: a perfect knife is 1, and costs more to pull with.
   * This and the next two are in the file of a captured aircraft: there they
   * are the command's `--sharpness` and `--friction`
   */
  leadingEdgeSharpness?: number;

  /**
   * The equivalent skin friction coefficient: 0.0035 for a fighter (the
   * default), 0.0026 for an airliner
   */
  skinFriction?: number;

  /** How much worse than the ideal body its volume is laid out, 2 by default */
  waveDragEfficiency?: number;

  limits?: Partial<FlightLimits>;
  control?: "fly-by-wire" | "direct";
  spoolSeconds?: number;
  controlRate?: number;

  /** Which way the model faces, as it was measured */
  forward?: Vec3;
  up?: Vec3;
};

/**
 * How to measure a model: as core's capture, about the model's own origin, and
 * its moving parts, from `@aeronautic/controls`.
 */
export type MeasureOptions = Omit<CaptureOptions, "position"> & {
  surfaces?: readonly MovingSurface[];
};
