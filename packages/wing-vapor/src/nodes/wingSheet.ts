import type { FloatNode, Vector3Node } from "@aeronautic/core";
import type { Texture } from "three";
import {
  max,
  clamp,
  mix,
  sqrt,
  sin,
  float,
  select,
  smoothstep,
  exp,
  min,
  log,
} from "three/tsl";
import {
  NOSE_RADIUS,
  SHOCK_WIDTH,
  NOSE_REACH,
  ROOT_BLUR,
  ROOT_FADE,
} from "../vaporConstants";
import {
  type VaporFieldNodes,
  type Part,
  shapeRow,
  karmanTsien,
  capped,
  FAR,
  joined,
} from "./fieldShared";
import { BOUND_SAFETY } from "./spans";
import { sideLoading } from "./tipVortices";

/** One station of the wing, and the point over it */
type StationNodes = {
  field: VaporFieldNodes;
  chord: FloatNode;
  thickness: FloatNode;

  /** The section's lift coefficient there */
  section: FloatNode;

  /** How far out, a share of the semispan, and aft, a share of the chord */
  eta: FloatNode;
  xi: FloatNode;

  /** `xi`, held on the chord */
  along: FloatNode;

  /** Above the upper surface, metres */
  height: FloatNode;
};

const stationAt = (
  field: VaporFieldNodes,
  shape: Texture,
  point: Vector3Node,
  side: FloatNode,
): StationNodes => {
  const eta = point.z.div(field.semispanMeters);

  // The station: leading edge, chord, mid-plane and thickness; and its loading
  const station = shapeRow(shape, eta, 0);
  const spread = shapeRow(shape, eta, 1);
  const loading = max(
    spread.x.mul(sideLoading(field, point.z.mul(side))).add(spread.y.mul(side)),
    0,
  );
  const chord = max(station.y, 0.05);
  const thickness = station.w;
  const xi = point.x.sub(station.x).div(chord);
  const along = clamp(xi, 0, 1);
  const surface = station.z.add(
    thickness.mul(chord).mul(2).mul(along).mul(along.oneMinus()),
  );

  return {
    field,
    chord,
    thickness,
    section: field.sectionLiftMeters.mul(loading).div(chord),
    eta,
    xi,
    along,
    height: point.y.sub(surface),
  };
};

/** The suction normal to the edge at one share of the chord */
const normalPressure = (
  { field, section, thickness }: StationNodes,
  at: FloatNode,
): FloatNode => {
  const liftShape = mix(
    sqrt(at.oneMinus().div(at.add(NOSE_RADIUS))),
    at.oneMinus().mul(Math.PI),
    field.separation,
  );

  return karmanTsien(
    section
      .div(-Math.PI)
      .mul(liftShape)
      .sub(thickness.mul(1.3).mul(sin(at.mul(Math.PI))))
      .div(field.cos2Sweep),
    field.wingBeta,
    field.wingKt,
  );
};

/**
 * The shock: where the subsonic suction comes back through sonic, pushed aft
 * as Mach one nears. Thin-airfoil theory inverted, as `shockStation`.
 */
const shockAt = ({ field, section }: StationNodes): FloatNode => {
  const target = field.wingSonic
    .mul(field.wingBeta)
    .div(field.wingKt.mul(field.wingSonic).oneMinus())
    .mul(field.cos2Sweep);
  const suctionPeak = target.mul(-Math.PI).div(max(section, 1e-6));
  const q2 = suctionPeak.mul(suctionPeak);
  const sonicAt = clamp(
    mix(
      q2.mul(-NOSE_RADIUS).add(1).div(q2.add(1)),
      suctionPeak.div(-Math.PI).add(1),
      field.separation,
    ),
    0,
    1,
  );

  return select(
    field.wingSupersonic
      .greaterThan(0.5)
      .or(field.wingSonic.greaterThanEqual(0)),
    float(1),
    sonicAt.add(sonicAt.oneMinus().mul(field.wingTravel)),
  );
};

/** The pressure coefficient, with its supersonic pocket and shock */
const pressureCoefficient = (station: StationNodes): FloatNode => {
  const { field, chord, along } = station;
  const here = normalPressure(station, along);
  const peak = normalPressure(station, float(0.1));
  const shock = shockAt(station);

  // Behind it the droplets last a few milliseconds before they have
  // evaporated, a short tail on the hard edge
  const ahead = max(
    smoothstep(
      shock.sub(SHOCK_WIDTH),
      shock.add(SHOCK_WIDTH),
      along,
    ).oneMinus(),
    exp(
      max(along.sub(shock), 0)
        .mul(chord)
        .negate()
        .div(max(field.evaporationMeters, 1e-3)),
    ),
  );
  const pocket = mix(max(here, field.wingSonic), min(here, peak), ahead);

  return select(peak.lessThan(field.wingSonic), pocket, here);
};

/** The sheet's edges: the body's side, the tip and the chord's two ends */
const sheetFade = ({ field, eta, xi, height }: StationNodes): FloatNode => {
  const root = field.rootSpanMeters.div(field.semispanMeters);
  const blur = height.mul(ROOT_BLUR).div(field.semispanMeters);

  return smoothstep(root.sub(blur), root.add(ROOT_FADE).add(blur), eta)
    .mul(smoothstep(0.9, 1, eta).oneMinus())
    .mul(smoothstep(-0.04, 0, xi))
    .mul(smoothstep(1, 1.06, xi).oneMinus());
};

/**
 * How far outside the layer over the planform, as far up as it can fog. Its
 * edges are swept, so they are nearer than they are along the stream.
 */
const outsideSheet = (
  { field, chord, xi, height }: StationNodes,
  span: FloatNode,
): FloatNode =>
  max(
    max(
      max(height.negate(), height.sub(field.wingBoundMeters)),
      max(xi.negate(), xi.sub(1.06)).mul(chord).mul(field.edgeCos),
    ),
    max(field.rootSpanMeters.sub(span), span.sub(field.semispanMeters)),
  ).mul(BOUND_SAFETY);

/**
 * The wing's upper surface at one point.
 * @param field The field
 * @param shape The wing's tables
 * @param point The point, z folded
 * @param side Which wing, +1 or -1: the point is folded
 * @returns Its part of the field
 * @internal
 */
export const wingPart = (
  field: VaporFieldNodes,
  shape: Texture,
  point: Vector3Node,
  side: FloatNode,
): Part => {
  const station = stationAt(field, shape, point, side);
  const { chord, along, eta, height } = station;
  const reach = field.wingReach
    .mul(min(chord, field.reachChordMeters))
    .mul(min(along.add(NOSE_RADIUS).div(NOSE_REACH), 1));

  // What it would be at the surface, and so how high up it still fogs: it
  // falls off as exp(-height / reach)
  const atSurface = capped(
    pressureCoefficient(station).mul(field.wingScale).negate(),
    field.wingCap,
  ).mul(sheetFade(station));
  const top = reach.mul(
    log(max(atSurface, 1e-6).div(max(field.saturationDeficit, 1e-6))),
  );

  return {
    deficit: select(
      height.lessThan(0).or(eta.greaterThanEqual(1)),
      float(0),
      atSurface.mul(exp(height.negate().div(reach))),
    ),
    outside: select(
      field.wingBoundMeters.greaterThan(0),
      outsideSheet(station, point.z),
      float(FAR),
    ),

    // Fine in the sheet and coarser above where it still fogs: in clear air
    // its own steps would refine the march through whatever else is there,
    // and the change in step would show as an edge
    step: clamp(max(reach.mul(0.25), height.sub(top).mul(0.5)), 0.04, 1),
  };
};

/**
 * The wing's upper surface at one point.
 * @param field The field
 * @param shape The wing's tables
 * @param point The point, z folded
 * @param side Which wing, +1 or -1: the point is folded
 * @returns The deficit, the distance outside the layer it can fog in and the
 *   step
 * @example
 * ```tsx
 * import { type VaporFieldNodes, wingSheet } from "@aeronautic/wing-vapor/nodes";
 * import type { Texture } from "three";
 * import { vec3 } from "three/tsl";
 *
 * declare const field: VaporFieldNodes;
 * declare const shape: Texture;
 *
 * const deficit = wingSheet(field, shape, vec3(2, 0.5, 3));
 *
 * console.log(deficit);
 * ```
 */
export const wingSheet = (
  field: VaporFieldNodes,
  shape: Texture,
  point: Vector3Node,
  side: FloatNode = float(1),
): Vector3Node => joined(wingPart(field, shape, point, side));
