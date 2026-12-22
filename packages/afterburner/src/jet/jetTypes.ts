/**
 * Everything about one jet that is constant along it.
 */
export type JetState = {
  /** How much reheat is lit, 0 to 1 */
  burner: number;

  /** Whether the engine breathes air, 0 for a rocket and 1 for a jet */
  breathes: number;

  /** The exit pressure over the ambient, once altitude and flight have moved it */
  pressureRatio: number;

  /** The fully expanded jet: once the exhaust has reached ambient pressure */
  mach: number;
  temperatureKelvin: number;
  velocityMetersPerSecond: number;
  radiusMeters: number;

  /** How far the potential core lasts, inside which the axis is still exhaust */
  coreLengthMeters: number;

  /** dr½/dx of the mixing layer before the core closes, and after */
  spreadNear: number;
  spreadFar: number;

  /**
   * The shock train: how far apart the cells are, how far the gas swings
   * either side of the jet's temperature through one, as a share of it, how far down the train
   * lasts, and where the first disk stands, in cells
   */
  shockSpacingMeters: number;
  shockHeat: number;
  shockLengthMeters: number;
  firstDisk: number;

  /** What the fuel left in the exhaust adds where it burns, in kelvin */
  afterburningKelvin: number;

  /**
   * What the friction slowing the jet adds, in kelvin: a quarter of its
   * kinetic energy over the air as heat, where jet and air are evenly mixed
   */
  kineticKelvin: number;

  /**
   * How much thinner the gas is once expanded than at the exit plane
   * What it carries, its soot and its radicals, is diluted by the same
   */
  thinning: number;

  /**
   * The static temperature at the exit plane, before the jet has expanded, as
   * the nozzle is built: what its burner and turbine are rated by
   */
  exitTemperatureKelvin: number;

  /**
   * And as the nozzle is flown: opened up by the ram, the gas leaves it
   * faster and cooler, nearer the jet it expands into
   */
  lipTemperatureKelvin: number;

  /** How much denser the gas is behind a Mach disk than in the jet */
  compression: number;

  /**
   * How much of the soot survives into the far plume, once thin air has
   * left the mixing layer too little oxygen to burn it
   */
  sootSurvival: number;

  /**
   * How much soot the engine makes against what it makes at sea level,
   * standing: a jet's falls with the pressure it burns at, a rocket's is its
   * chamber's and stays
   */
  sootFormed: number;

  /** How far the camera opens up for the plume, against full power */
  adaptation: number;

  /**
   * How bright the dry engine's turbine and jet pipe glow, seen up the nozzle,
   * the exposure divided out. Zero for a rocket, and once the burner lights
   * it is drowned out
   */
  glow: number;

  /**
   * The reheat flame burning in the jet pipe, as its soot's absorption per
   * metre: how nearly black it looks up the nozzle depends on how far a ray
   * runs through it before it meets the wall. Zero dry, and for a rocket,
   * whose chamber is far up its throat
   */
  pipeFlame: number;

  /**
   * How far the plume is drawn, and how wide the field is at each end of it,
   * its outline's reach and all
   */
  reachMeters: number;
  outerNearMeters: number;
  outerFarMeters: number;
};
