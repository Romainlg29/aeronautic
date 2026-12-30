import { captureViews } from "@aeronautic/core";
import {
  measureAirframe,
  type VaporAirframe,
  defaultVaporAirframe,
} from "@aeronautic/wing-vapor";
import { shapeStation } from "@aeronautic/wing-vapor/physics";
import { type Object3D, Vector3 } from "three";
import { dragTable, WAVE_DRAG_EFFICIENCY } from "./aerodynamics";
import type {
  MeasureOptions,
  AircraftShape,
  AircraftOptions,
  PropellerInput,
} from "./aircraftOptions";
import { resolveEngine } from "./build/engines";
import { resolvePropeller } from "./build/propellers";
import { capturedWheels, resolveContacts } from "./build/contacts";
import { resolveWheels } from "./build/wheels";
import { buildSurfaces, trapezoidArea } from "./build/liftingSurfaces";
import {
  measureBody,
  measureFins,
  measureControls,
  bodyFrame,
} from "./measure";
import { buildCaptured } from "./capture/buildCaptured";
import type { FlightData } from "./capture/readFlightData";
import { MOST_BLADED } from "./stateLayout";
import {
  MACH_STEPS,
  type Aircraft,
  type AircraftEngine,
  type Vec3,
} from "./types";

/**
 * Measure a model: about a third of a second for a detailed one, once.
 * @param object The model
 * @param options Its frame and which meshes to keep, as the capture's, and
 *   its moving parts, from `@aeronautic/controls`
 * @returns The shape
 * @example
 * ```tsx
 * import { measureShape } from "@aeronautic/flight-model";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const shape = measureShape(model);
 *
 * console.log(shape);
 * ```
 */
export const measureShape = (
  object: Object3D,
  options: MeasureOptions = {},
): AircraftShape => {
  const views = captureViews(object, options);
  const wing = measureAirframe(views);

  // The wing's upper skin, at its thickest
  const skin = (out: number) => {
    const station = shapeStation(wing.shape, out);

    return station.midMeters + (station.thickness * station.chordMeters) / 2;
  };

  return {
    wing,
    body: measureBody(views, Math.max(wing.shape.rootSpanMeters, 0.3)),
    fins: measureFins(views, skin),
    controls: measureControls(object, options.surfaces ?? [], options),
  };
};

/**
 * Radii of gyration over half the length each turn is about, squared: a jet
 * fighter's (Raymer, Aircraft Design)
 */
const GYRATION_ROLL = 0.23 ** 2;
const GYRATION_PITCH = 0.38 ** 2;
const GYRATION_YAW = 0.52 ** 2;

const defaultLimits = () => ({
  maxLoadFactor: 9,
  minLoadFactor: -3,
  maxAngleOfAttackRadians: (28 * Math.PI) / 180,
  rollRateRadiansPerSecond: (220 * Math.PI) / 180,
  sideslipRadians: (10 * Math.PI) / 180,
});

/** What the inlets swallow, which does not have to go round */
const inletArea = (engines: readonly AircraftEngine[]): number =>
  engines
    .filter(({ breathes }) => breathes)
    .reduce(
      (sum, { settings }) => sum + Math.PI * settings.nozzleRadiusMeters ** 2,
      0,
    );

/** A jet fighter's inertia, spread as Raymer has it */
const estimatedInertia = (
  massKilograms: number,
  spanMeters: number,
  lengthMeters: number,
): Vec3 => {
  const quarter = massKilograms / 4;

  return [
    quarter * GYRATION_PITCH * lengthMeters ** 2,
    quarter * GYRATION_YAW * ((spanMeters + lengthMeters) / 2) ** 2,
    quarter * GYRATION_ROLL * spanMeters ** 2,
  ];
};

/** Its drag at every Mach number */
const bodyDrag = (
  body: AircraftShape["body"],
  wing: VaporAirframe,
  options: AircraftOptions,
  engines: readonly AircraftEngine[],
): Float64Array =>
  dragTable({
    wettedAreaSquareMeters: body.wettedAreaSquareMeters,
    skinFriction: options.skinFriction ?? 0.0035,
    crossSectionSquareMeters: Math.max(
      body.crossSectionSquareMeters - inletArea(engines),
      body.crossSectionSquareMeters / 2,
    ),
    lengthMeters: body.lengthMeters,
    waveDragEfficiency: options.waveDragEfficiency ?? WAVE_DRAG_EFFICIENCY,
    wing,
  });

/** What only a measured shape says of the aircraft */
type Airframe = Omit<
  Aircraft,
  | "addedContacts"
  | "centreOfMass"
  | "contacts"
  | "control"
  | "controlRate"
  | "engines"
  | "frame"
  | "fuelKilograms"
  | "limits"
  | "massKilograms"
  | "propellers"
  | "rotors"
  | "spoolSeconds"
  | "wheels"
>;

const measuredAirframe = (
  shape: AircraftShape,
  options: AircraftOptions,
  engines: readonly AircraftEngine[],
  middle: Vec3,
): Airframe => {
  const massKilograms = Math.max(options.massKilograms, 1);
  const wing: VaporAirframe = {
    ...defaultVaporAirframe(),
    ...shape.wing.airframe,
    massKilograms,
    leadingEdgeSharpness: options.leadingEdgeSharpness ?? 0.5,
  };
  const { body } = shape;
  const wingAreaSquareMeters = trapezoidArea(wing);

  return {
    inertiaKilogramSquareMeters:
      options.inertiaKilogramSquareMeters ??
      estimatedInertia(massKilograms, wing.spanMeters, body.lengthMeters),
    wingAreaSquareMeters,
    spanMeters: wing.spanMeters,
    surfaces: buildSurfaces(shape, wing, middle),
    captured: null,
    dragAreaSquareMeters: bodyDrag(body, wing, options, engines),
    bodyVolumeCubicMeters: body.volumeCubicMeters,
    sideAreaSquareMeters: body.sideAreaSquareMeters,
    sideAreaAtMeters: body.sideAreaAtMeters - middle[2],
    gearDragSquareMeters: 0.02 * wingAreaSquareMeters,
    airbrakeDragSquareMeters: 0.05 * wingAreaSquareMeters,
    flapDragSquareMeters: 0.03 * wingAreaSquareMeters,
  };
};

const capturedAirframe = (
  data: FlightData,
  options: AircraftOptions,
  middle: Vec3,
): Airframe => {
  const [pitch, yaw, roll] = data.inertiaSquareMeters;
  const massKilograms = Math.max(options.massKilograms, 1);

  return {
    inertiaKilogramSquareMeters: options.inertiaKilogramSquareMeters ?? [
      pitch * massKilograms,
      yaw * massKilograms,
      roll * massKilograms,
    ],
    wingAreaSquareMeters: data.wingAreaSquareMeters,
    spanMeters: data.spanMeters,
    captured: buildCaptured(data, middle),
    // One that was measured is added with where it pulls
    gearDragSquareMeters: data.gear ? 0 : data.gearDragSquareMeters,
    airbrakeDragSquareMeters: data.airbrakeDragSquareMeters,

    // All of these are in the tables
    surfaces: [],
    dragAreaSquareMeters: new Float64Array(MACH_STEPS),
    bodyVolumeCubicMeters: 0,
    sideAreaSquareMeters: 0,
    sideAreaAtMeters: 0,
    flapDragSquareMeters: 0,
  };
};

const resolvePropellers = (
  inputs: readonly PropellerInput[],
  object: Object3D | null,
  toBody: (point: Vector3) => Vector3,
) => {
  if (inputs.length > MOST_BLADED) {
    throw new Error(
      `@aeronautic/flight-model: ${inputs.length} propellers, and an aircraft has at most ${MOST_BLADED}. Give one for each side, with the power of them all.`,
    );
  }

  return inputs.map((input) => resolvePropeller(input, object, toBody));
};

/**
 * An aircraft, from its shape and what the shape does not say.
 * @param shape What was measured, or what `readFlightData` read of an
 *   aircraft captured ahead of time
 * @param options The mass, the engines, and anything to say outright
 * @param object The model, if an engine is given as a node of it
 * @returns The aircraft, ready to fly
 * @example
 * ```tsx
 * import { type EngineSettings, buildAircraft, measureShape, FlightModel } from "@aeronautic/flight-model";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 * declare const settings: EngineSettings;
 *
 * const aircraft = buildAircraft(measureShape(model), {
 *   massKilograms: 12_000,
 *   engines: [{ settings, at: [0, 0, 6] }],
 * });
 *
 * new FlightModel({ aircraft });
 * ```
 */
export const buildAircraft = (
  shape: AircraftShape | FlightData,
  options: AircraftOptions,
  object: Object3D | null = null,
): Aircraft => {
  const massKilograms = Math.max(options.massKilograms, 1);
  const frame = bodyFrame(options);
  const toBody = frame.clone().invert();
  const origin: Vec3 = "machs" in shape ? shape.centreOfMassMeters : [0, 0, 0];
  const middle = options.centreOfMass
    ? new Vector3().fromArray(options.centreOfMass).applyQuaternion(toBody)
    : new Vector3(...origin);
  const middleOfBody = middle.toArray();
  const intoBody = (point: Vector3) =>
    point.applyQuaternion(toBody).sub(middle);
  const engines = (options.engines ?? []).map((engine) =>
    resolveEngine(engine, object, intoBody),
  );
  const airframe =
    "machs" in shape
      ? capturedAirframe(shape, options, middleOfBody)
      : measuredAirframe(shape, options, engines, middleOfBody);

  return {
    ...airframe,
    massKilograms,
    fuelKilograms:
      options.fuelKilograms === undefined
        ? null
        : Math.min(Math.max(options.fuelKilograms, 0), massKilograms * 0.95),
    centreOfMass:
      options.centreOfMass ?? middle.clone().applyQuaternion(frame).toArray(),
    frame: [frame.x, frame.y, frame.z, frame.w],
    engines,
    propellers: resolvePropellers(options.propellers ?? [], object, intoBody),
    rotors: null,
    wheels: resolveWheels(
      options.wheels ?? capturedWheels(options.collision, frame),
      massKilograms,
      object,
      intoBody,
    ),
    ...resolveContacts(options.collision, middleOfBody),
    limits: { ...defaultLimits(), ...options.limits },
    control: options.control ?? "fly-by-wire",
    spoolSeconds: options.spoolSeconds ?? 0.8,
    controlRate: options.controlRate ?? 3,
  };
};

/**
 * An aircraft straight from its model: `measureShape`, then
 * `buildAircraft`.
 * @param object The model
 * @param options The mass, the engines, the moving parts, and how to measure
 * @returns The aircraft, ready to fly
 * @example
 * ```tsx
 * import { type EngineSettings, createAircraft, FlightModel } from "@aeronautic/flight-model";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 * declare const settings: EngineSettings;
 *
 * const aircraft = createAircraft(model, {
 *   massKilograms: 12_000,
 *   engines: [{ settings, at: [0, 0, 6] }],
 * });
 *
 * new FlightModel({ aircraft });
 * ```
 */
export const createAircraft = (
  object: Object3D,
  options: AircraftOptions & MeasureOptions,
): Aircraft => buildAircraft(measureShape(object, options), options, object);
