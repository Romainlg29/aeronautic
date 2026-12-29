import { moistAir } from "@aeronautic/core";
import { boundCone } from "./bounds/cone";
import { boundEdges } from "./bounds/edges";
import { boundTips } from "./bounds/tips";
import { boundWing, wingExtent } from "./bounds/wing";
import { buildField, type VaporMoment } from "./field/buildField";
import { coneDeficit } from "./field/cone";
import { cachedEdgePath, edgeDeficit } from "./field/edgeVortices";
import { tipDeficit, trailLayout } from "./field/tipVortices";
import { wingDeficit } from "./field/wingSheet";
import { straightTrails } from "./trails";
import { solvedLoading } from "./solved/SolvedLoading";
import { BOUND_FLOOR } from "./vaporConstants";
import type { VaporBox, VaporGeometry, VaporState } from "./vaporTypes";
import { trapezoidShape } from "./wingShape";

/**
 * A box nothing is in.
 * @internal
 */
export const NO_BOX: VaporBox = { min: [0, 0, 0], max: [0, 0, 0] };

/**
 * The whole field's deficit at one point.
 * @param geometry The field
 * @param x Aft
 * @param y Up
 * @param z Out along the span
 * @returns The deficit
 * @example
 * ```tsx
 * import { type VaporState, vaporDeficit } from "@aeronautic/wing-vapor/physics";
 *
 * declare const state: VaporState;
 *
 * const result = vaporDeficit(state, 2, 0.5, 3);
 *
 * console.log(result);
 * ```
 */
export const vaporDeficit = (
  geometry: VaporGeometry,
  x: number,
  y: number,
  z: number,
): number =>
  tipDeficit(geometry, x, y, z) +
  edgeDeficit(geometry, x, y, z) +
  wingDeficit(geometry, x, y, z) +
  coneDeficit(geometry, x, y, z);

const boxRound = (boxes: readonly VaporBox[]): VaporBox => {
  if (boxes.length === 0) return NO_BOX;

  const corner = (
    pick: (...values: number[]) => number,
    side: "min" | "max",
  ): VaporBox["min"] => [
    pick(...boxes.map((box) => box[side][0])),
    pick(...boxes.map((box) => box[side][1])),
    pick(...boxes.map((box) => box[side][2])),
  ];

  return { min: corner(Math.min, "min"), max: corner(Math.max, "max") };
};

/**
 * Work out the field and its bounds for one moment of flight.
 * @param moment The airframe, how it flies, the day and the look
 * @returns The state
 * @example
 * ```tsx
 * import { defaultVaporAirframe, defaultVaporFlight, defaultVaporAir, defaultVaporLook } from "@aeronautic/wing-vapor";
 * import { vaporState } from "@aeronautic/wing-vapor/physics";
 *
 * const result = vaporState({
 *   airframe: defaultVaporAirframe(),
 *   flight: defaultVaporFlight(),
 *   air: defaultVaporAir(),
 *   look: defaultVaporLook(),
 * });
 *
 * console.log(result);
 * ```
 */
export const vaporState = (moment: VaporMoment): VaporState => {
  const { airframe, air: day, history } = moment;
  const given = moment.shape ?? trapezoidShape(airframe);
  const solved =
    moment.solved === undefined
      ? solvedLoading(moment.lift, given)
      : moment.solved;
  const shape = solved?.shape ?? given;
  const air = moistAir(
    day.altitudeMeters,
    day.relativeHumidity,
    day.temperatureOffsetKelvin,
  );
  const { field, flight } = buildField({ ...moment, solved }, air, shape);

  // Straight for now: the tips' bounds set how long they are, and they are
  // laid along the history once that is known
  const geometry: VaporGeometry = {
    field,
    shape,
    path:
      solved?.path ??
      cachedEdgePath(shape, field.edgeApexMeters, field.edgeLengthMeters),
    trails: straightTrails(trailLayout(field)),
    secondTrails: straightTrails(trailLayout(field, "second")),
  };

  // Where a part's deficit falls to what condenses it is clear air. Floored:
  // within a hair of saturation the last thousandths make a haze too thin to
  // see, and following it out would make the boxes enormous
  const needed = Math.max(field.saturationDeficit, BOUND_FLOOR);
  const extent = wingExtent(shape);
  const tips = boundTips(geometry, needed, history);
  const edges = boundEdges(geometry, needed, extent.low);
  const wing = boundWing(geometry, needed, extent);
  const boxes = [
    ...tips,
    ...edges.boxes,
    ...(wing ? [wing] : []),
    ...boundCone(geometry, needed),
  ];

  field.trailSpacingMeters = geometry.trails.spacingMeters;
  field.secondSpacingMeters = geometry.secondTrails.spacingMeters;

  return {
    ...geometry,
    air,
    flight,
    carried: solved?.carried ?? null,
    bounds: boxRound(boxes),
    edgeLine: edges.line,
    wingBox: wing ?? NO_BOX,
    visible: boxes.length > 0,
  };
};
