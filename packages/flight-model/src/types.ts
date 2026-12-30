// What an aircraft is, once everything about it is worked out
// See docs/design/flight-model.md

import type { BladeShape } from "./blades/bladeTypes";
import type { FlightData } from "./capture/readFlightData";

/** A point or a direction, in metres or without a unit */
export type Vec3 = readonly [number, number, number];

/**
 * An engine, as the afterburner's params describe it. An `AfterburnerParams`
 * is one, so the plume that is drawn is the thrust that pushes, its mixture
 * and all: `resolveAfterburnerParams({ propellant })` gives both.
 */
export type EngineSettings = {
  /** The exit's radius, metres: a shaped exit's is the round one of its area */
  nozzleRadiusMeters: number;

  /** The Mach number at the exit plane */
  exitMach: number;

  /** Exit pressure over sea level's, at full power, standing */
  pressureRatio: number;

  /** The exhaust's static temperature at the exit: full power, and dry */
  exitTemperatureKelvin: number;
  dryTemperatureKelvin: number;

  /** The exhaust's ratio of specific heats, and its molar mass */
  gamma: number;
  molarMassGramsPerMole: number;

  /**
   * The exit's temperature the engine was built to run at, if the settings
   * have moved off it: a rocket on another mixture. Its pumps still move the
   * same mass, so a cooler chamber is a lower pressure and less thrust. Left
   * out, `exitTemperatureKelvin` is what it was built for
   */
  designTemperatureKelvin?: number;
};

/**
 * An engine, resolved, where the stepping reads it.
 */
export type AircraftEngine = {
  settings: EngineSettings;

  /** Whether it breathes air: a jet, not a rocket */
  breathes: boolean;

  /** Its exhaust, from the centre of mass, in the body's axes */
  at: Vec3;

  /** How far its nozzle turns: nose up and nose right, radians; 0 if fixed */
  vectorPitchRadians: number;
  vectorYawRadians: number;

  /** What the settings' thrust is multiplied by to meet its rating */
  dryScale: number;
  reheatScale: number;
};

/**
 * What a propeller's blades do, worked out ahead: thrust then torque, by
 * their pitch, the inflow's angle and the tips' Mach number.
 */
export type PropellerTable = {
  finestRadians: number;
  pitchStep: number;
  pitches: number;
  inflowStep: number;
  inflows: number;
  machs: Float64Array;
  loads: Float64Array;
};

/**
 * A propeller and the engine that turns it, resolved.
 */
export type AircraftPropeller = {
  /** Its hub, from the centre of mass, in the body's axes */
  at: Vec3;
  radiusMeters: number;
  blades: number;

  /** 1 if its top goes to the right, seen from behind, and -1 to the left */
  turns: 1 | -1;

  /** Its rated speed, and its engine's torque there at sea level */
  rotorSpeedRadiansPerSecond: number;
  torqueNewtonMeters: number;

  /** The engine is blown up to its sea level power as high as here */
  ratedAltitudeMeters: number;
  fuelKilogramsPerJoule: number;
  inertiaKilogramSquareMeters: number;

  /** What its governor pitches the blades between: alike if they are fixed */
  finestRadians: number;
  coarsestRadians: number;
  table: PropellerTable;
};

/**
 * One of a helicopter's rotors, resolved.
 */
export type HelicopterRotor = {
  /** Its hub, from the centre of mass, in the body's axes */
  at: Vec3;
  shape: BladeShape;
  rotorSpeedRadiansPerSecond: number;
  leastCollectiveRadians: number;
  mostCollectiveRadians: number;
};

/**
 * What a helicopter's control holds it within.
 */
export type HelicopterLimits = {
  /** How far the full stick has it pitch and bank, radians */
  pitchRadians: number;
  bankRadians: number;

  /** How fast the full pedals turn it, radians a second */
  yawRateRadiansPerSecond: number;
};

/**
 * A helicopter's rotors and the engines that turn them, resolved.
 */
export type HelicopterRotors = {
  main: HelicopterRotor;
  tail: HelicopterRotor;

  /** 1 if the main one turns counterclockwise from above, or else -1 */
  turns: 1 | -1;
  cyclicRadians: number;

  /** How long the disc takes to follow the stick */
  lagSeconds: number;

  /** What the hub turns the body with for the disc's lean */
  hubNewtonMetersPerRadian: number;
  inertiaKilogramSquareMeters: number;
  maxPowerWatts: number;
  ratedAltitudeMeters: number;
  fuelKilogramsPerJoule: number;
  limits: HelicopterLimits;
};

/**
 * One lifting surface: a wing, a tailplane, a canard or a fin, in strips.
 */
export type LiftingSurface = {
  kind: "wing" | "canard" | "tail" | "fin";
  areaSquareMeters: number;

  /** tan of the leading edge's sweep, for what sideslip does to a wing */
  sweepTan: number;

  /** Where it stalls, radians, and over how much more it is wholly separated */
  stallRadians: number;

  /** Where a leading-edge vortex starts to burst, and is burst to the apex */
  burstRadians: number;
  burstApexRadians: number;

  /** How far its edge is sharp enough for the flow to part along it, 0 to 1 */
  edgeParted: number;

  /** How much the wing's downwash takes off its angle, per unit of its lift */
  downwash: number;

  /** By Mach number, `MACH_STEPS` entries `MACH_STEP` apart */
  potential: Float64Array;
  vortex: Float64Array;
  suction: Float64Array;

  /** `STRIP_STRIDE` numbers a strip: see `STRIP` */
  strips: Float64Array;
};

/**
 * How finely the Mach tables are cut, and how far they go: Mach 4
 * @internal
 */
export const MACH_STEP = 0.05;
/** @internal */
export const MACH_STEPS = 81;

/**
 * What a strip's numbers are, by offset
 * @internal
 */
export const STRIP = {
  /** Its leading edge, from the centre of mass, and its chord */
  x: 0,
  y: 1,
  z: 2,
  chord: 3,
  /** Its share of the surface's area, weighted by the loading */
  area: 4,
  /** Which way its lift goes */
  nx: 5,
  ny: 6,
  /** Which way is outboard along x: 1, -1, or 0 for no sweep effect */
  outboard: 7,
  /**
   * What each full control does to its angle, radians: nose up, right wing
   * down, nose right and flaps, slower than sound and then faster
   */
  pitch: 8,
  roll: 9,
  yaw: 10,
  flap: 11,
  pitchFast: 12,
  rollFast: 13,
  yawFast: 14,
  flapFast: 15,
  /** Where a control's lift acts, as a share of the chord, past Mach one */
  controlAt: 16,
} as const;

/** @internal */
export const STRIP_STRIDE = 17;

/**
 * A wheel, or a bogie of them, resolved.
 */
export type AircraftWheel = {
  /**
   * The middle of its axle as the aircraft stands, from the centre of mass, in
   * the body's axes
   */
  at: Vec3;
  radiusMeters: number;

  /** How far its leg and tire give, and how much of it they have standing */
  travelMeters: number;
  standingMeters: number;

  stiffnessNewtonsPerMeter: number;
  dampingNewtonSecondsPerMeter: number;

  /** How far the full pedals steer it, slow */
  steerRadians: number;
  hasBrake: boolean;
};

/**
 * What of an aircraft's skin the ground can touch.
 */
export type BodyContacts = {
  /** Three numbers each, from the centre of mass in the body's axes */
  places: Float64Array;

  /** The model's name for what is at each */
  parts: readonly string[];

  /** How far the furthest is: higher than that none touches */
  reachMeters: number;
};

/**
 * What the control system holds the aircraft within.
 */
export type FlightLimits = {
  /** The most it pulls and pushes, in g */
  maxLoadFactor: number;
  minLoadFactor: number;

  /** The greatest angle of attack, radians */
  maxAngleOfAttackRadians: number;

  /** Full stick's roll rate, radians a second */
  rollRateRadiansPerSecond: number;

  /** Full pedal's sideslip, radians */
  sideslipRadians: number;
};

/**
 * How an aircraft captured ahead of time flies, where the stepping reads it.
 */
export type CapturedAirframe = {
  data: FlightData;

  /** Its centre of mass from the one it was captured with, body's axes */
  fromCaptured: Vec3;

  /** What a radian lifts at each Mach number of the tables, m² */
  liftSlopes: Float64Array;

  /** What its gear adds all the way down, if that was measured */
  gearLoads: Float64Array | null;
};

/**
 * An aircraft, ready to fly.
 */
export type Aircraft = {
  massKilograms: number;

  /** How much of that is fuel that burns off, or null if none does */
  fuelKilograms: number | null;

  /** About the body's x (pitch), y (yaw) and z (roll), kg m² */
  inertiaKilogramSquareMeters: Vec3;

  /** The centre of mass in the model's own frame, metres */
  centreOfMass: Vec3;

  /** The model's own frame from the body's axes, as a quaternion */
  frame: readonly [number, number, number, number];

  wingAreaSquareMeters: number;
  spanMeters: number;

  /** None if it was captured: its tables have them all */
  surfaces: LiftingSurface[];

  /** Its tables, if it was captured ahead of time */
  captured: CapturedAirframe | null;
  engines: AircraftEngine[];
  propellers: AircraftPropeller[];

  /** A helicopter's, or null */
  rotors: HelicopterRotors | null;

  /** What it stands on with its gear down */
  wheels: AircraftWheel[];

  /** What else of it touches the ground, or null if it goes through */
  contacts: BodyContacts | null;

  /** And of what it may carry, by name */
  addedContacts: ReadonlyMap<string, BodyContacts>;

  /** Parasite drag area by Mach number: skin friction and wave drag, m² */
  dragAreaSquareMeters: Float64Array;

  /**
   * The body's own, if it was not captured: volume, side area and where that is,
   * aft of the mass
   */
  bodyVolumeCubicMeters: number;
  sideAreaSquareMeters: number;
  sideAreaAtMeters: number;

  /** What the gear, the air brake and the flaps add, all the way out, m² */
  gearDragSquareMeters: number;
  airbrakeDragSquareMeters: number;
  flapDragSquareMeters: number;

  limits: FlightLimits;

  /** `fly-by-wire`, or `direct`: the stick straight to the surfaces */
  control: "fly-by-wire" | "direct";

  /** How fast the engines follow the throttle, seconds */
  spoolSeconds: number;

  /** How fast the surfaces and nozzles go, in full throws a second */
  controlRate: number;
};
