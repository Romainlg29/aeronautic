/**
 * An aircraft's wing as a trapezoid and its body as a round one, in metres and
 * radians: what its lift is worked out from.
 *
 * In the airframe's own frame: x aft, y up and z out along the left wing, every
 * station measured from the model's origin.
 */
export type WingAirframe = {
  /** Tip to tip */
  spanMeters: number;

  /**
   * The wing's chord where its leading and trailing edges, carried inboard,
   * meet the centreline: the theoretical root of a trapezoidal planform
   */
  rootChordMeters: number;

  /** And at the tip */
  tipChordMeters: number;

  /**
   * How far the leading edge is swept back
   *
   * Past about 45 degrees the flow separates off it at any useful angle of
   * attack and rolls into a vortex lying over the wing. The more
   * swept it is, the later that vortex bursts
   */
  leadingEdgeSweepRadians: number;

  /**
   * Where the leading edge meets the centreline, how far aft of the origin
   * Negative is ahead of it
   */
  apexMeters: number;

  /** How high the wing's mid-plane is above the origin, at the centreline */
  wingHeightMeters: number;

  /** The wing's dihedral; negative is anhedral */
  dihedralRadians: number;

  /** Thickness over chord: a fighter's is 4 to 6 per cent, an airliner's 10 */
  thickness: number;

  /**
   * How far out the wing leaves the body, from the centreline
   * The leading-edge vortex starts here, and there is no wing inboard of it
   */
  rootSpanMeters: number;

  /**
   * The fuselage, as a body of revolution of the same volume: how far ahead
   * of the origin the nose is, how long and how fat
   */
  noseMeters: number;
  fuselageLengthMeters: number;
  fuselageRadiusMeters: number;

  /** How high the fuselage's axis is above the origin */
  fuselageHeightMeters: number;

  /**
   * How sharp the leading edge is, 0 to 1
   *
   * How much of its suction the edge sheds as a vortex, which the Polhamus
   * analogy turns into lift. 1 for a knife's edge, 0 for a round one that
   * holds the flow. 0.5 is what thin wings lost in wind tunnels
   */
  leadingEdgeSharpness: number;
};
