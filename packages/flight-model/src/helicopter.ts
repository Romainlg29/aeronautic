import type { BladeShape } from "./blades/bladeTypes";
import { type Object3D, Vector3 } from "three";
import { placeInModel } from "./build/placeInModel";
import { capturedWheels, resolveContacts } from "./build/contacts";
import { resolveWheels } from "./build/wheels";
import type { HelicopterOptions, RotorInput } from "./helicopterOptions";
import { bodyFrame } from "./measure";
import {
  MACH_STEPS,
  type Aircraft,
  type HelicopterRotor,
  type HelicopterRotors,
  type Vec3,
} from "./types";

const SEA_LEVEL_DENSITY = 1.225;
const LIFT_SLOPE = 5.73;

/** A utility helicopter's radii of gyration over its length, squared: a UH-60's */
const GYRATION: Vec3 = [0.18 ** 2, 0.175 ** 2, 0.065 ** 2];

/** What only an aeroplane has: a helicopter's control reads no limit of these */
const WINGLESS = {
  wingAreaSquareMeters: 0,
  surfaces: [],
  captured: null,
  engines: [],
  propellers: [],
  bodyVolumeCubicMeters: 0,
  gearDragSquareMeters: 0,
  airbrakeDragSquareMeters: 0,
  flapDragSquareMeters: 0,
  limits: {
    maxLoadFactor: 3,
    minLoadFactor: 0,
    maxAngleOfAttackRadians: Math.PI / 2,
    rollRateRadiansPerSecond: 1,
    sideslipRadians: 0,
  },
};

const defaultLimits = () => ({
  pitchRadians: 0.45,
  bankRadians: 0.8,
  yawRateRadiansPerSecond: 0.8,
});

const resolveRotor = (
  input: RotorInput,
  range: readonly [number, number],
  place: (at: RotorInput["at"]) => Vec3,
): HelicopterRotor => {
  const { radiusMeters, blades, chordMeters } = input;
  const [least, most] = input.collectiveRadians ?? range;
  const shape: BladeShape = {
    radiusMeters,
    blades,
    chordMeters,
    rootMeters: 0.1 * radiusMeters,
    twistRadians: input.twistRadians ?? 0.17,
    zeroLiftRadians: 0,
  };

  return {
    at: place(input.at),
    shape,
    rotorSpeedRadiansPerSecond: input.rotorSpeedRadiansPerSecond,
    leastCollectiveRadians: least,
    mostCollectiveRadians: most,
  };
};

/** One blade's inertia about its hinge, by how light it is for the air. */
const bladeInertia = (
  { chordMeters, radiusMeters }: BladeShape,
  lockNumber: number,
): number =>
  (SEA_LEVEL_DENSITY * LIFT_SLOPE * chordMeters * radiusMeters ** 4) /
  lockNumber;

const resolveRotors = (
  options: HelicopterOptions,
  place: (at: RotorInput["at"]) => Vec3,
): HelicopterRotors => {
  const { rotor: given, tailRotor, maxPowerWatts } = options;
  const main = resolveRotor(given, [0, 0.32], place);
  const lockNumber = Math.max(given.lockNumber ?? 8, 1);
  const inertia = bladeInertia(main.shape, lockNumber);
  const hinge = Math.min(Math.max(given.hingeOffset ?? 0.05, 0), 0.3);
  const speed = main.rotorSpeedRadiansPerSecond;

  return {
    main,
    tail: resolveRotor(tailRotor, [-0.15, 0.4], place),
    turns: given.turns === "right" ? -1 : 1,
    cyclicRadians: given.cyclicRadians ?? 0.2,
    lagSeconds: 16 / (lockNumber * speed),
    // A blade's pull at its hinge, half the blades of them each way
    hubNewtonMetersPerRadian:
      (given.blades / 2) * ((1.5 * hinge) / (1 - hinge)) * inertia * speed ** 2,
    inertiaKilogramSquareMeters: given.blades * inertia,
    maxPowerWatts,
    ratedAltitudeMeters: Math.max(options.ratedAltitudeMeters ?? 0, 0),
    fuelKilogramsPerJoule: options.fuelKilogramsPerJoule ?? 1e-7,
    limits: { ...defaultLimits(), ...options.limits },
  };
};

const estimatedInertia = (massKilograms: number, length: number): Vec3 => [
  massKilograms * GYRATION[0] * length ** 2,
  massKilograms * GYRATION[1] * length ** 2,
  massKilograms * GYRATION[2] * length ** 2,
];

/**
 * A helicopter: a main rotor and a tail rotor, turned by the same engines. Its
 * body is not measured: it takes the mass, the rotors and the power.
 *
 * It flies in a `FlightModel` as any aircraft does. The throttle is the lever,
 * which pitches the main rotor's blades: about half of it hovers.
 * @param options The helicopter
 * @param object The model, if a rotor or a wheel is given as a node of it
 * @returns The aircraft, ready to fly
 * @example
 * ```tsx
 * import { createHelicopter, FlightModel } from "@aeronautic/flight-model";
 *
 * // A UH-60, about its centre of mass
 * const helicopter = createHelicopter({
 *   massKilograms: 8000,
 *   maxPowerWatts: 2_100_000,
 *   rotor: {
 *     at: [0, 2.1, 0],
 *     radiusMeters: 8.18,
 *     blades: 4,
 *     chordMeters: 0.53,
 *     rotorSpeedRadiansPerSecond: 27,
 *   },
 *   tailRotor: {
 *     at: [0.35, 2.2, 9.9],
 *     radiusMeters: 1.68,
 *     blades: 4,
 *     chordMeters: 0.25,
 *     rotorSpeedRadiansPerSecond: 124,
 *   },
 * });
 *
 * new FlightModel({ aircraft: helicopter }).input({ throttle: 0.52 });
 * ```
 */
export const createHelicopter = (
  options: HelicopterOptions,
  object: Object3D | null = null,
): Aircraft => {
  const massKilograms = Math.max(options.massKilograms, 1);
  const frame = bodyFrame(options);
  const toBody = frame.clone().invert();
  const centreOfMass = options.centreOfMass ?? [0, 0, 0];
  const middle = new Vector3().fromArray(centreOfMass).applyQuaternion(toBody);
  const intoBody = (point: Vector3) =>
    point.applyQuaternion(toBody).sub(middle);
  const rotors = resolveRotors(options, (at) =>
    intoBody(placeInModel(at, object)).toArray(),
  );
  const { radiusMeters } = rotors.main.shape;
  const discSquareMeters = Math.PI * radiusMeters ** 2;
  const tailMeters = rotors.tail.at[2];
  const lengthMeters = options.lengthMeters ?? Math.abs(tailMeters) * 1.6;
  const drag = options.dragAreaSquareMeters ?? 0.014 * discSquareMeters;

  return {
    massKilograms,
    fuelKilograms:
      options.fuelKilograms === undefined
        ? null
        : Math.min(Math.max(options.fuelKilograms, 0), massKilograms * 0.95),
    inertiaKilogramSquareMeters:
      options.inertiaKilogramSquareMeters ??
      estimatedInertia(massKilograms, lengthMeters),
    centreOfMass,
    frame: [frame.x, frame.y, frame.z, frame.w],
    spanMeters: 2 * radiusMeters,
    rotors,
    wheels: resolveWheels(
      options.wheels ?? capturedWheels(options.collision, frame),
      massKilograms,
      object,
      intoBody,
    ),
    ...resolveContacts(options.collision, middle.toArray()),
    dragAreaSquareMeters: new Float64Array(MACH_STEPS).fill(drag),
    sideAreaSquareMeters:
      options.sideAreaSquareMeters ?? 0.1 * discSquareMeters,
    sideAreaAtMeters: options.sideAreaAtMeters ?? 0.15 * tailMeters,
    ...WINGLESS,
    control: options.control === "direct" ? "direct" : "fly-by-wire",
    spoolSeconds: 0.15,
    controlRate: 5,
  };
};
