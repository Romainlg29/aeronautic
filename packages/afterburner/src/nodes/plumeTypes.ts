import type {
  BooleanNode,
  Vector2Node,
  Vector3Node,
  FloatNode,
} from "@aeronautic/core";
import type { AfterburnerProfile } from "../types";

// The plume as a jet: a temperature field and what is in it
// See docs/design/afterburner.md

/** Under this a divisor has degenerated. */
export const PLUME_EPSILON = 1e-5;

/**
 * The air the profile puts the engines in, as `atmosphere` works it out.
 */
export type PlumeAirNodes = {
  /** In kelvin */
  temperatureKelvin: FloatNode;

  /** As shares of sea level's on a standard day */
  pressure: FloatNode;
  density: FloatNode;

  /** Metres per second */
  sound: FloatNode;

  /** Stagnation over static pressure, at the inlet */
  ram: FloatNode;
};

/**
 * The profile, one float node per dial and a vector toward the sun, usually
 * uniforms, and the air it is.
 */
export type PlumeProfileNodes = {
  [Key in Exclude<keyof AfterburnerProfile, "sunDirection">]: FloatNode;
} & {
  sunDirection: Vector3Node;
  air: PlumeAirNodes;
};

/**
 * One engine's params, as nodes, before the jet is worked out from them.
 */
export type PlumeEngineNodes = {
  nozzleRadius: FloatNode;
  exitMach: FloatNode;
  pressureRatio: FloatNode;
  exitTemperature: FloatNode;
  dryTemperature: FloatNode;
  gamma: FloatNode;
  molarMass: FloatNode;
  soot: FloatNode;
  sootSurvival: FloatNode;
  particles: FloatNode;
  afterburning: FloatNode;
  turbulence: FloatNode;
  meander: FloatNode;
  throttle: FloatNode;
};

/**
 * One jet, as the fragment sees it: everything constant along it.
 * Every length is in metres, already scaled to the nozzle's world.
 */
export type PlumeJetNodes = {
  /** The fully expanded jet: its radius and its speed */
  radius: FloatNode;
  velocity: FloatNode;

  /** How long the potential core is, and how far the plume is drawn */
  coreLength: FloatNode;
  reach: FloatNode;

  /**
   * The fully expanded static temperature, and what the mixing layer adds to
   * it at an even mix: the fuel left burning, and the friction's heat
   */
  temperature: FloatNode;
  afterburning: FloatNode;

  /**
   * How much thinner the expanded jet is than the exit plane, which dilutes
   * what it carries: its soot, its particles, its radicals
   */
  thinning: FloatNode;

  /**
   * The static temperature at the exit plane, before the jet has expanded: a
   * jet's nozzle opened up by the ram lets the gas out cooler. A rocket high
   * up leaves its bell far hotter than it is once expanded
   */
  lipTemperature: FloatNode;

  /**
   * How much denser the gas is behind a Mach disk than in the jet, the
   * normal shock's ratio weighted by how strong the train is
   */
  compression: FloatNode;

  /**
   * What burns behind each Mach disk, in kelvin: an air-breathing engine's core
   * still carries air, and the fuel it has left relights where a disk heats it.
   * A rocket's core has no oxygen, so its fuel only burns at the edge
   */
  reheat: FloatNode;

  /**
   * The shock train: how far the gas swings through a cell as a share of the jet,
   * how far it lasts, how far apart the cells are, and where the first stands
   */
  shockHeat: FloatNode;
  shockLength: FloatNode;
  shockSpacing: FloatNode;
  firstDisk: FloatNode;

  /** dr½/dx before the core closes and after */
  spreadNear: FloatNode;
  spreadFar: FloatNode;

  /** What is in the gas: absorption per metre of pure exhaust */
  soot: FloatNode;
  sootSurvival: FloatNode;
  particles: FloatNode;
  albedo: FloatNode;

  bandColor: Vector3Node;
  bandStrength: FloatNode;

  /**
   * How bright the dry engine's turbine glows up the nozzle, the exposure
   * divided out
   */
  glow: FloatNode;

  turbulence: FloatNode;
  meander: FloatNode;
  refraction: FloatNode;

  /** A per nozzle offset, so no two engines move in step */
  seed: FloatNode;

  /** The widest the field reaches at the far end of the plume, outline and all */
  outerRadius: FloatNode;

  /** The exit's outline, for a nozzle that isn't round. Left out, it is */
  outline?: PlumeOutlineNodes;
};

/**
 * The radius of an outline in one direction across the plume, in nozzle radii.
 * @param direction Unit length, in the outline's own axes: x across its width,
 * y up its height
 * @param frame Where the plume is being sampled
 * @returns How far out the outline is that way, over `nozzleRadiusMeters`
 */
export type PlumeOutlineRadius = (
  direction: Vector2Node,
  frame: PlumeFrame,
) => FloatNode;

/**
 * A nozzle exit's outline, as the field reads it.
 *
 * Inside the outline is inside the nozzle, and downstream the jet mixes round:
 * the field measures how far out a point is against the outline at the lip, and
 * against a circle once the outline has relaxed.
 */
export type PlumeOutlineNodes = {
  /** The roll's cosine and sine: the outline turned about +X, right handed */
  roll: Vector2Node;

  /**
   * Width over height, the superellipse's exponent, and its mean semi-axis
   * over the radius of the round exit of its area
   */
  aspect: FloatNode;
  squareness: FloatNode;
  areaScale: FloatNode;

  /** How far the outline reaches from the axis, in nozzle radii */
  reach: FloatNode;

  /** How far downstream it lasts, in potential core lengths, before it is round */
  length: FloatNode;

  /** Any outline, in place of the superellipse. `reach` must bound it */
  radius?: PlumeOutlineRadius;
};

/**
 * Everything the field functions read.
 */
export type PlumeContext = {
  jet: PlumeJetNodes;
  profile: PlumeProfileNodes;

  /** Seconds, whatever clock the plume runs on */
  time: FloatNode;

  /** Temperature to radiance, a luminance of one at the reference temperature */
  blackbody: (temperatureKelvin: FloatNode) => Vector3Node;

  /** The sun, for the particles to scatter. Left out, only the sky lights them */
  sun?: PlumeSunNodes;
};

/**
 * The sun as one pixel of the plume sees it.
 */
export type PlumeSunNodes = {
  /** Toward the sun, unit length, in the nozzle's frame */
  direction: Vector3Node;

  /**
   * How much of the sun's light the particles send down this ray, against
   * what they would if they scattered evenly every way: `plumeSunPhase`
   */
  phase: FloatNode;
};

/**
 * What the bound and the field share at one point, worked out once.
 */
export type PlumeFrame = {
  point: Vector3Node;

  /** Metres downstream, and how far through the potential core, 0 to 1 */
  x: FloatNode;
  core: FloatNode;

  halfWidth: FloatNode;

  /** The centreline excess, 0 to 1, and the local centreline velocity */
  centre: FloatNode;
  speed: FloatNode;

  /** The station the flow has carried this point from, in metres */
  station: FloatNode;

  /** How thick the mixing layer is here */
  layer: FloatNode;

  /**
   * The point off the meandering axis, and how far off it is: against the
   * nozzle's outline, as the radius of the round exit it stands in for
   */
  lateral: Vector2Node;
  radial: FloatNode;

  /**
   * How much further than `radial` the field may reach from the axis, the
   * outline's widest over its mean, one once the jet is round
   */
  spread: FloatNode;
};

/**
 * What a hook sees about one sample of the plume.
 */
export type PlumeSampleContext = PlumeFrame & {
  context: PlumeContext;

  /** How much of the gas here is exhaust, 0 to 1: the mixture fraction */
  mixture: FloatNode;

  /** How far out the sample sits, in half-widths, after the eddies */
  across: FloatNode;
};

/**
 * Ways to change what the plume is made of without rewriting it.
 * Every hook is TSL, built once when the material compiles.
 */
export type PlumeFieldHooks = {
  /**
   * The eddies, in [0, 1], replacing the built-in noise volume.
   * @param flow The point in flow space: x runs aft with the gas, yz across it
   */
  turbulence?: (
    flow: Vector3Node,
    frame: PlumeFrame & { context: PlumeContext },
  ) => FloatNode;

  /** The temperature at a sample, in kelvin, after the shocks and burning */
  temperature?: (
    temperatureKelvin: FloatNode,
    sample: PlumeSampleContext,
  ) => FloatNode;

  /** What a sample emits per metre, in linear radiance, before exposure */
  emission?: (emission: Vector3Node, sample: PlumeSampleContext) => Vector3Node;
};

/**
 * What one sample of the plume is.
 */
export type PlumeFieldSample = {
  /** Kelvin */
  temperature: FloatNode;

  /** How much of the gas is exhaust, 0 to 1 */
  mixture: FloatNode;

  /** Extinction per metre, per primary */
  extinction: Vector3Node;

  /** What it emits per metre, per primary, before exposure */
  emission: Vector3Node;
};

/**
 * Options compiled into the field.
 */
export type PlumeFieldOptions = {
  /** Octaves of eddy noise, 1 to 3 */
  octaves: number;

  hooks?: PlumeFieldHooks;
};

/**
 * One step of the march, as the field is asked about it.
 * @internal
 */
export type PlumeStep = {
  /** x: how much one sample covers, y: how much axis it covers */
  footprint: Vector2Node;

  /** Whether to draw the eddies, the detail tier's switch */
  turbulent: BooleanNode;
};
