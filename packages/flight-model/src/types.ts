// What an aircraft is, once everything about it is worked out
//
// `Aircraft` is plain numbers and typed arrays, nothing from three: it is
// made once, on the main thread, from the model and the engines, and copied
// whole to a worker. The stepping reads it and never writes it
//
// The body's axes are three's: x out along the right wing, y up, z aft. The
// aircraft flies along -z. Turns are about them, so nose up is positive about
// x, nose right negative about y, right wing down negative about z

/** A point or a direction, in metres or without a unit */
export type Vec3 = readonly [number, number, number];

/**
 * An engine, as the afterburner's params describe it. An `AfterburnerParams`
 * is one, so the plume that is drawn is the thrust that pushes, its mixture
 * and all: `resolve_afterburner_params({ propellant })` gives both.
 */
export type EngineSettings = {
  /** The exit's radius, metres: a shaped exit's is the round one of its area */
  nozzleRadiusM: number;

  /** The Mach number at the exit plane */
  exitMach: number;

  /** Exit pressure over sea level's, at full power, standing */
  pressureRatio: number;

  /** The exhaust's static temperature at the exit: full power, and dry */
  exitTemperatureK: number;
  dryTemperatureK: number;

  /** The exhaust's ratio of specific heats, and its molar mass */
  gamma: number;
  molarMassGPerMol: number;

  /**
   * The exit's temperature the engine was built to run at, if the settings
   * have moved off it: a rocket on another mixture. Its pumps still move the
   * same mass, so a cooler chamber is a lower pressure and less thrust. Left
   * out, `exitTemperatureK` is what it was built for
   */
  designTemperatureK?: number;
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
  vectorPitchRad: number;
  vectorYawRad: number;

  /** What the settings' thrust is multiplied by to meet its rating */
  dryScale: number;
  reheatScale: number;
};

/**
 * One lifting surface: a wing, a tailplane, a canard or a fin, in strips.
 */
export type LiftingSurface = {
  kind: "wing" | "canard" | "tail" | "fin";
  areaM2: number;

  /** tan of the leading edge's sweep, for what sideslip does to a wing */
  sweepTan: number;

  /** Where it stalls, radians, and over how much more it is wholly separated */
  stallRad: number;

  /** Where a leading-edge vortex starts to burst, and is burst to the apex */
  burstRad: number;
  burstApexRad: number;

  /** How much the wing's downwash takes off its angle, per unit of its lift */
  downwash: number;

  /** By Mach number, `MACH_STEPS` entries `MACH_STEP` apart */
  potential: Float64Array;
  vortex: Float64Array;
  suction: Float64Array;

  /** `STRIP_STRIDE` numbers a strip: see `STRIP` */
  strips: Float64Array;
};

/** How finely the Mach tables are cut, and how far they go: Mach 4 */
export const MACH_STEP = 0.05;
export const MACH_STEPS = 81;

/** What a strip's numbers are, by offset */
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

export const STRIP_STRIDE = 17;

/**
 * What the control system holds the aircraft within.
 */
export type FlightLimits = {
  /** The most it pulls and pushes, in g */
  maxLoadFactor: number;
  minLoadFactor: number;

  /** The greatest angle of attack, radians */
  maxAngleOfAttackRad: number;

  /** Full stick's roll rate, radians a second */
  rollRateRadPerS: number;

  /** Full pedal's sideslip, radians */
  sideslipRad: number;
};

/**
 * An aircraft, ready to fly.
 */
export type Aircraft = {
  massKg: number;

  /** About the body's x (pitch), y (yaw) and z (roll), kg m² */
  inertiaKgM2: Vec3;

  /** The centre of mass in the model's own frame, metres */
  centreOfMass: Vec3;

  /** The model's own frame from the body's axes, as a quaternion */
  frame: readonly [number, number, number, number];

  wingAreaM2: number;
  spanM: number;

  surfaces: LiftingSurface[];
  engines: AircraftEngine[];

  /** Parasite drag area by Mach number: skin friction and wave drag, m² */
  dragAreaM2: Float64Array;

  /** The body's own: volume, side area and where that is, aft of the mass */
  bodyVolumeM3: number;
  sideAreaM2: number;
  sideAreaAtM: number;

  /** What the gear, the air brake and the flaps add, all the way out, m² */
  gearDragM2: number;
  airbrakeDragM2: number;
  flapDragM2: number;

  limits: FlightLimits;

  /** `fly-by-wire`, or `direct`: the stick straight to the surfaces */
  control: "fly-by-wire" | "direct";

  /** How fast the engines follow the throttle, seconds */
  spoolS: number;

  /** How fast the surfaces and nozzles go, in full throws a second */
  controlRate: number;
};
