import { AIR_GAMMA } from "@aeronautic/core";
import {
  karmanTsien,
  criticalPressure,
  compressibilityBeta,
  oncePerMach,
} from "../aerodynamics";
import {
  SHOCK_WIDTH,
  WING_FIELD_HEIGHT,
  WING_HEIGHT_MIN_BETA,
  ROOT_BLUR,
  ROOT_FADE,
  NOSE_RADIUS,
  NOSE_REACH,
  MAX_LOCAL_MACH,
  SHOCK_TRAVEL,
} from "../vaporConstants";
import { type VaporGeometry, type VaporField } from "../vaporTypes";
import { clamped, smoothstep } from "../math";
import { shapeStation } from "../wingShape";
import { sideLoading } from "./tipVortices";

/** One station of the wing, and how it is loaded */
type LoadedStation = {
  chordMeters: number;
  thickness: number;

  /** The section's lift coefficient, attached flow only */
  section: number;
};

/**
 * The pressure coefficient on the surface at one share of the chord. Where
 * the flow passes sonic there is a rooftop at about the suction the peak
 * reaches, ended by a shock further aft the faster the flight.
 */
const surfacePressure = (
  field: VaporField,
  station: LoadedStation,
  along: number,
): number => {
  const { section, thickness, chordMeters } = station;
  const mach = field.normalMach;

  // Simple sweep theory: what the flow normal to the sweep makes of it
  const normal = (at: number) =>
    karmanTsien(
      (-(section / Math.PI) * liftShape(at, field.separation) -
        1.3 * thickness * Math.sin(Math.PI * at)) /
        field.cos2Sweep,
      mach,
    );
  const coefficient = normal(along);
  const sonic = criticalPressure(mach);
  const peak = normal(0.1);

  if (peak >= sonic) return coefficient;

  // Behind the shock the droplets last a few milliseconds before they have
  // evaporated, a short tail on the hard edge
  const shock = shockStation(field, section, sonic, mach);
  const ahead = Math.max(
    1 - smoothstep(shock - SHOCK_WIDTH, shock + SHOCK_WIDTH, along),
    Math.exp(
      (-Math.max(along - shock, 0) * chordMeters) /
        Math.max(field.evaporationMeters, 1e-3),
    ),
  );

  return (
    Math.min(coefficient, peak) * ahead +
    Math.max(coefficient, sonic) * (1 - ahead)
  );
};

/** The sheet's edges: the body's side, the tip and the chord's two ends */
const sheetFade = (
  field: VaporField,
  eta: number,
  xi: number,
  heightMeters: number,
): number => {
  const root = field.rootSpanMeters / field.semispanMeters;
  const blur = (ROOT_BLUR * heightMeters) / field.semispanMeters;

  return (
    smoothstep(root - blur, root + ROOT_FADE + blur, eta) *
    (1 - smoothstep(0.9, 1, eta)) *
    smoothstep(-0.04, 0, xi) *
    (1 - smoothstep(1, 1.06, xi))
  );
};

/**
 * The wing's upper-surface deficit at one point.
 * @param geometry The field
 * @param x Aft
 * @param y Up
 * @param z Out along the span; folded
 * @returns The deficit
 * @example
 * ```tsx
 * import { type VaporState, wingDeficit } from "@aeronautic/wing-vapor/physics";
 *
 * declare const state: VaporState;
 *
 * const result = wingDeficit(state, 2, 0.5, 3);
 *
 * console.log(result);
 * ```
 */
export const wingDeficit = (
  { field, shape }: Pick<VaporGeometry, "field" | "shape">,
  x: number,
  y: number,
  z: number,
): number => {
  const span = Math.abs(z);
  const eta = span / field.semispanMeters;

  if (eta >= 1) return 0;

  const station = shapeStation(shape, span);
  const { thickness } = station;
  const chordMeters = Math.max(station.chordMeters, 0.05);
  const xi = (x - station.leadingMeters) / chordMeters;
  const along = clamped(xi, 0, 1);
  const height =
    y - (station.midMeters + 2 * thickness * chordMeters * along * (1 - along));

  if (height < 0) return 0;

  // The vortex lift is the leading-edge vortex's, not the section's
  const loading =
    station.loading * sideLoading(field, z) + station.asymmetry * Math.sign(z);
  const section =
    (field.sectionLiftMeters * Math.max(loading, 0)) / chordMeters;
  const mach = field.normalMach;
  const coefficient = surfacePressure(
    field,
    { chordMeters, thickness, section },
    along,
  );

  // Up from the surface it decays, reaching further as Mach one nears
  const reach =
    ((WING_FIELD_HEIGHT * Math.min(chordMeters, field.reachChordMeters)) /
      Math.max(compressibilityBeta(mach), WING_HEIGHT_MIN_BETA)) *
    noseReach(along);

  return (
    cappedDeficit(-(AIR_GAMMA / 2) * mach * mach * coefficient, mach) *
    Math.exp(-height / reach) *
    sheetFade(field, eta, xi, height)
  );
};

/**
 * How high a wing's field reaches at one station, against its reach mid-chord.
 * @param xi Along the chord, 0 to 1
 * @returns The share
 * @internal
 */
const noseReach = (xi: number): number =>
  Math.min((xi + NOSE_RADIUS) / NOSE_REACH, 1);

/**
 * Hold a linear theory's deficit to what the flow can reach.
 *
 * Linear theory's suction diverges as Mach one nears; a real pocket's local
 * Mach number rarely passes about 1.4 before the shock ending it separates the
 * flow. So the deficit is eased into the one isentropic expansion to that
 * Mach number makes, unchanged while it is well short of it.
 * @param deficit The linear theory's deficit
 * @param mach The Mach number the flow meets the body at
 * @returns The deficit, held
 * @internal
 */
export const cappedDeficit = (deficit: number, mach: number): number => {
  const cap = mostDeficit(mach);

  return deficit > 0 ? cap * (1 - Math.exp(-deficit / cap)) : deficit;
};

/**
 * The deficit an isentropic expansion to `MAX_LOCAL_MACH` makes.
 * @param mach The Mach number it expands from
 * @returns The deficit
 * @internal
 */
export const mostDeficit = oncePerMach((mach: number): number =>
  expansionDeficit(mach, MAX_LOCAL_MACH),
);

/**
 * The deficit an isentropic expansion from one Mach number to another makes.
 * @param mach The Mach number it expands from
 * @param local The Mach number it reaches
 * @returns The deficit
 * @internal
 */
export const expansionDeficit = (mach: number, local: number): number => {
  const half = (AIR_GAMMA - 1) / 2;

  return (
    1 -
    ((1 + half * mach * mach) / (1 + half * local * local)) **
      (AIR_GAMMA / (AIR_GAMMA - 1))
  );
};

/**
 * How a section's lift is spread along its upper surface, over c_l / π.
 *
 * Attached, thin-airfoil theory's: a suction peak at the leading edge, held
 * finite by its radius. Once the flow separates off a sharp edge that peak is
 * the leading-edge vortex's, and what the attached flow still carries falls
 * off linearly to the trailing edge, the same lift spread differently.
 * @param xi Along the chord, 0 to 1
 * @param separation How much has separated, 0 to 1
 * @returns The shape
 * @internal
 */
const liftShape = (xi: number, separation: number): number =>
  Math.sqrt((1 - xi) / (xi + NOSE_RADIUS)) * (1 - separation) +
  Math.PI * (1 - xi) * separation;

/**
 * Where a wing section's shock stands, as a share of its chord.
 * @param field The field
 * @param section The section's lift coefficient
 * @param sonic The critical pressure coefficient
 * @param mach The normal Mach number
 * @returns The chordwise station
 * @internal
 */
const shockStation = (
  field: VaporField,
  section: number,
  sonic: number,
  mach: number,
): number => {
  if (mach >= 1 || sonic >= 0) {
    return 1;
  }

  // Where the subsonic suction rises back through sonic: Kármán–Tsien
  // inverted to the incompressible coefficient, then thin-airfoil theory
  // inverted to the station, the thickness left out
  const beta = compressibilityBeta(mach);
  const k = (mach * mach) / (2 * (1 + beta));
  const target = ((sonic * beta) / (1 - k * sonic)) * field.cos2Sweep;

  // Attached, √((1-ξ)/ξ) inverts in closed form; separated, the load is
  // carried as π(1-ξ), which does too. Between, the stations are blended
  const suctionPeak = (-target * Math.PI) / Math.max(section, 1e-6);
  const q2 = suctionPeak * suctionPeak;
  const attached = (1 - q2 * NOSE_RADIUS) / (1 + q2);
  const separated = 1 - suctionPeak / Math.PI;
  const station = Math.min(
    Math.max(attached + (separated - attached) * field.separation, 0),
    1,
  );

  return station + (1 - station) * SHOCK_TRAVEL * smoothstep(0.75, 1, mach);
};
