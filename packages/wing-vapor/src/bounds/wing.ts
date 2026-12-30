import { compressibilityBeta } from "../aerodynamics";
import { wingDeficit } from "../field/wingSheet";
import {
  BOUND_CHORD,
  WING_FIELD_HEIGHT,
  WING_HEIGHT_MIN_BETA,
} from "../vaporConstants";
import type { VaporBox, VaporGeometry } from "../vaporTypes";
import {
  SHAPE_STATIONS,
  shapeStation,
  stationSpan,
  type WingShape,
} from "@aeronautic/core";

/**
 * The wing outboard of the body
 * @internal
 */
export type WingExtent = {
  front: number;
  back: number;
  low: number;
  high: number;

  /** Its longest chord */
  deepest: number;
};

/** How many stations across the span the strongest suction is looked for at */
const SPAN_LOOKS = 6;

/**
 * How far the wing reaches outboard of the body, for the boxes.
 * @param shape The wing
 * @returns Its extent
 * @internal
 */
export const wingExtent = (shape: WingShape): WingExtent => {
  const extent = {
    front: Infinity,
    back: -Infinity,
    low: Infinity,
    high: -Infinity,
    deepest: 0,
  };

  for (let station = 0; station < SHAPE_STATIONS; station++) {
    if (stationSpan(shape, station + 1) < shape.rootSpanMeters) continue;

    const leading = shape.leadingMeters[station];
    const chord = shape.chordMeters[station];
    const middle = shape.midMeters[station];
    const half = shape.thickness[station] * chord * 0.5;

    extent.front = Math.min(extent.front, leading);
    extent.back = Math.max(extent.back, leading + chord);
    extent.low = Math.min(extent.low, middle - half);
    extent.high = Math.max(extent.high, middle + half);
    extent.deepest = Math.max(extent.deepest, chord);
  }

  return extent;
};

/** The strongest suction one point of the chord makes, over both wings */
const strongestAt = (
  geometry: VaporGeometry,
  chordShare: number,
  spanShare: number,
): number => {
  const { semispanMeters, rootSpanMeters } = geometry.shape;
  const span = rootSpanMeters + (semispanMeters - rootSpanMeters) * spanShare;
  const station = shapeStation(geometry.shape, span);
  const { leadingMeters, midMeters, chordMeters, thickness } = station;
  const x = leadingMeters + chordMeters * chordShare;
  const y =
    midMeters +
    2 * thickness * chordMeters * chordShare * (1 - chordShare) +
    1e-3;
  const z = Math.min(span, semispanMeters * 0.999);

  // Both wings: a roll or a sideslip loads one harder
  return Math.max(
    wingDeficit(geometry, x, y, z),
    wingDeficit(geometry, x, y, -z),
  );
};

/**
 * Bound the wing's upper surface: the strongest suction it makes, and how
 * high that reaches before it no longer condenses.
 * @param geometry The field, whose wing bound is written
 * @param needed The deficit that condenses
 * @param extent How far the wing reaches
 * @returns The box both wings can fog in, or null
 * @internal
 */
export const boundWing = (
  geometry: VaporGeometry,
  needed: number,
  extent: WingExtent,
): VaporBox | null => {
  const { field } = geometry;
  let strongest = 0;

  for (const chordShare of BOUND_CHORD) {
    for (let look = 0; look <= SPAN_LOOKS; look++) {
      strongest = Math.max(
        strongest,
        strongestAt(geometry, chordShare, look / SPAN_LOOKS),
      );
    }
  }

  if (needed >= 1 || strongest <= needed || !Number.isFinite(extent.front)) {
    return null;
  }

  const reach =
    (WING_FIELD_HEIGHT * Math.min(extent.deepest, field.reachChordMeters)) /
    Math.max(compressibilityBeta(field.normalMach), WING_HEIGHT_MIN_BETA);

  field.wingBoundMeters = reach * Math.log(strongest / needed) * 1.1 + 0.05;

  return {
    min: [
      extent.front - 0.05 * extent.deepest,
      extent.low - 0.05,
      -field.semispanMeters,
    ],
    max: [
      extent.back + 0.1 * field.tipChordMeters,
      extent.high + field.wingBoundMeters,
      field.semispanMeters,
    ],
  };
};
