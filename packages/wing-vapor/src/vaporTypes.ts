import type { MoistAir } from "@aeronautic/core";
import type { FlightState } from "./aerodynamics";
import type { TrailPaths } from "./trails";
import type { WingShape } from "./wingShape";

/**
 * Every number the shader needs to rebuild the field, worked out on the CPU.
 */
export type VaporField = {
  /** The flight */
  mach: number;
  speedMetersPerSecond: number;

  /**
   * The free stream's direction in the canonical frame: aft and up by the
   * angle of attack, and sideways by the sideslip
   */
  cosAlpha: number;
  sinAlpha: number;
  flowZ: number;

  /**
   * How much harder one side is loaded than the other, at the tip: a roll's
   * downgoing wing meets the air at a higher angle, and a sideslip's windward
   * wing is less swept. Positive loads the +z side
   */
  rollBias: number;
  slipBias: number;

  /** ρ / (8π² p): a vortex's pressure deficit per Γ² over (r² + r_c²) */
  vortexKelvin: number;

  /**
   * The least deficit that condenses anything, in the moistest air the
   * humidity spread allows. One means nothing will
   */
  saturationDeficit: number;

  /**
   * The wing's span, and where it leaves the body; the rest of its shape is
   * the table's
   */
  semispanMeters: number;
  rootSpanMeters: number;

  /** The tip: its leading edge, its chord and its height */
  tipLeadingMeters: number;
  tipChordMeters: number;
  tipHeightMeters: number;

  /**
   * The attached flow's lift, as a mean section lift times a chord: the
   * table's loading spreads it along the span
   */
  sectionLiftMeters: number;

  /**
   * The longest chord that sets how high the wing's field reaches: its mean.
   * A field is felt about as far off as the patch making it is wide, and a
   * finite wing's is no wider than its span allows. Inboard, where the strake
   * and the tail run together into one long body-borne chord, the local chord
   * would stand the sheet up in walls
   */
  reachChordMeters: number;

  /**
   * How much of the leading edge's suction peak has separated into the
   * leading-edge vortex, 0 to 1: a sharp edge past a few degrees sheds it all
   */
  separation: number;

  /** cos² of the mid-chord sweep, and the Mach number normal to it */
  cos2Sweep: number;

  /**
   * What a distance along the stream to the wing's edges is worth across
   * them, where they are swept the most: how far a ray can safely skip
   */
  edgeCos: number;
  normalMach: number;

  /**
   * The tip vortex: its core's circulation, its core radius squared just
   * behind the wing and how fast that grows per metre, how fast it sinks per
   * metre, and how far and how wide it can fog
   */
  tipCirculation: number;
  tipCore2SquareMeters: number;

  /**
   * Its core radius squared as it leaves the trailing edge, and how far
   * behind it the sheet takes to roll up: the circulation and the core grow
   * from their start to the rolled-up ones as 1 - e^(-s / roll-up)
   */
  tipStart2SquareMeters: number;
  tipRollupMeters: number;
  tipGrowthMeters: number;
  tipDescent: number;
  tipReachMeters: number;
  tipBoundMeters: number;

  /** How far along the air one trail point is from the next */
  trailSpacingMeters: number;

  /**
   * The same for a canard's or a tailplane's tips, if there are any: where
   * its tip is, and its vortex. A bound of zero means none fogs
   */
  secondSemispanMeters: number;
  secondTipLeadingMeters: number;
  secondTipChordMeters: number;
  secondTipHeightMeters: number;
  secondCirculation: number;
  secondCore2SquareMeters: number;
  secondStart2SquareMeters: number;
  secondRollupMeters: number;
  secondGrowthMeters: number;
  secondDescent: number;
  secondReachMeters: number;
  secondBoundMeters: number;
  secondSpacingMeters: number;

  /**
   * The leading-edge vortex: where it starts, how deep its well is before it
   * bursts, the edge's length, its core and height per metre of local
   * semispan, where it bursts, and how wide it can fog
   */
  edgeApexMeters: number;
  edgeWell: number;
  edgeLengthMeters: number;
  edgeCore: number;
  edgeHeight: number;
  edgeBurstMeters: number;
  edgeBoundMeters: number;

  /** How high above the wing its field can fog */
  wingBoundMeters: number;

  /**
   * How far behind a shock the droplets last before they have evaporated,
   * in metres: the airspeed times a droplet's evaporation time
   */
  evaporationMeters: number;

  /**
   * The body: its nose, length, radius, axis height; the strength of its
   * suction, where the shock stands and how far aft of it the flow has
   * recompressed, how much of it supersonic flight leaves, and how far out it
   * can fog
   */
  noseMeters: number;
  bodyLengthMeters: number;
  bodyRadiusMeters: number;
  bodyHeightMeters: number;
  coneStrength: number;
  coneShock: number;
  coneShockWidth: number;
  coneFade: number;
  coneBoundMeters: number;
};

/**
 * The leading-edge vortex's path, from where it starts to the end of the
 * edge, at `SHAPE_STATIONS` points evenly along it. Fixed by the wing's shape,
 * not by the flight: the angle of attack only lifts it.
 */
export type EdgePath = {
  /** How far out its core lies, metres from the centreline */
  spanMeters: Float32Array;

  /** How high the wing's upper surface is under it */
  surfaceMeters: Float32Array;

  /**
   * How far out the edge is from the root: the local semispan the conical
   * vortex scales with
   */
  reachMeters: Float32Array;

  /**
   * How strong the vortex is there, over one that grows evenly all along the
   * edge: 1 but where the flow was solved
   */
  growth: Float32Array;
};

/**
 * What a solved wing carries into its wake at each station of its table: its
 * lift for each metre out over the dynamic pressure, on the +z wing and on the
 * other.
 */
export type CarriedLift = {
  positive: Float32Array;
  negative: Float32Array;
};

/**
 * What the field is evaluated over: its numbers and the wing's tables.
 */
export type VaporGeometry = {
  field: VaporField;
  shape: WingShape;
  path: EdgePath;

  /**
   * The tip vortices' centrelines, laid along the flight path: the wing's,
   * and a canard's or a tailplane's
   */
  trails: TrailPaths;
  secondTrails: TrailPaths;
};

/**
 * A box in the canonical frame, by its least and its greatest corner.
 * @internal
 */
export type VaporBox = {
  min: [number, number, number];
  max: [number, number, number];
};

/**
 * How many straight stretches the edge vortex is bounded by: it is thin at the
 * apex and wide at the tip
 * @internal
 */
export const EDGE_STRETCHES = 3;

/**
 * One straight stretch of the edge vortex, and how far from it that fogs.
 * @internal
 */
export type EdgeStretch = {
  from: [number, number, number];
  to: [number, number, number];
  radiusMeters: number;
};

/**
 * Everything the vapour is drawn from, at one moment.
 */
export type VaporState = VaporGeometry & {
  air: MoistAir;
  flight: FlightState;

  /** What each station carries, or null where the lift's spread is estimated */
  carried: CarriedLift | null;

  /** The box the field fits in, in the canonical frame */
  bounds: VaporBox;

  /**
   * Where the edge vortex runs over the +z wing, and then how far past the
   * edge's end it fogs, and how wide it is there
   */
  edgeLine: {
    stretches: EdgeStretch[];
    runOnMeters: number;
    runOnRadiusMeters: number;
  };

  /**
   * The box the wing's surface can fog in, both wings in one: of no size when
   * its bound is zero
   */
  wingBox: VaporBox;

  /** Whether any of it can show at all */
  visible: boolean;
};
