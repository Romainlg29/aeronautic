import type { CaptureOptions } from "@aeronautic/core";
import type { MeasuredAirframe } from "@aeronautic/wing-vapor";
import type { Object3D } from "three";
import type {
  BodyShape,
  FinShape,
  ControlPanel,
  MovingSurface,
} from "./measure";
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
 * Everything about an aircraft its shape does not say.
 */
export type AircraftOptions = {
  massKilograms: number;

  /** Its engines. None for a glider */
  engines?: readonly EngineInput[];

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
   * How sharp the wing's leading edge is, 0 to 1. 1 by default, a fighter's.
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
