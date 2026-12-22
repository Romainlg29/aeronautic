import { clamped } from "../math";
import { Vector3 } from "three";
import {
  nearestAlong,
  trailPoint,
  type TrailLayout,
  type TrailPaths,
} from "../trails";
import { SIDE_LOADING, TIP_START_SHARE } from "../vaporConstants";
import type { VaporField, VaporGeometry } from "../vaporTypes";

/**
 * The pressure deficit of a Scully vortex.
 * @param field The field
 * @param circulation Its circulation
 * @param radius2 How far from its axis, squared
 * @param core2 Its core radius, squared
 * @returns The deficit, as a share of the free stream's pressure
 * @internal
 */
export const vortexDeficit = (
  field: VaporField,
  circulation: number,
  radius2: number,
  core2: number,
): number =>
  (field.vortexKelvin * circulation * circulation) /
  Math.max(radius2 + core2, 1e-6);

/**
 * The tip vortex's deficit at one point.
 * @param field The field
 * @param x Aft
 * @param y Up
 * @param z Out along the span; folded
 * @returns The deficit
 * @example
 * ```tsx
 * import { type VaporState, tipDeficit } from "@aeronautic/wing-vapor/physics";
 *
 * declare const state: VaporState;
 *
 * const result = tipDeficit(state, 8, 0, 6);
 *
 * console.log(result);
 * ```
 */
export const tipDeficit = (
  { field, trails, secondTrails }: VaporGeometry,
  x: number,
  y: number,
  z: number,
): number => {
  const point = scratchPoint.set(x, y, z);
  let deficit = 0;

  for (const which of ["wing", "second"] as const) {
    const tip = tipSource(field, which);
    const paths = which === "wing" ? trails : secondTrails;

    if (tip.circulation <= 0) {
      continue;
    }

    deficit +=
      sideDeficit(tip, paths, 1, point) + sideDeficit(tip, paths, -1, point);
  }

  return deficit;
};

/**
 * One lifting surface's tips: where they are and what their vortices are.
 * @internal
 */
export type TipSource = {
  leadingMeters: number;
  chordMeters: number;
  heightMeters: number;
  semispanMeters: number;
  circulation: number;
  core2SquareMeters: number;
  start2SquareMeters: number;
  rollupMeters: number;
  growthMeters: number;
  descent: number;
  reachMeters: number;
  vortexKelvin: number;
  cosAlpha: number;
  sinAlpha: number;
  flowZ: number;

  /** Each tip's circulation over the surface's, for a roll or a sideslip */
  positive: number;
  negative: number;
};

/**
 * The wing's tips, or a canard's or a tailplane's, from a field.
 * @param field The field
 * @param which Which surface
 * @returns Its tips
 * @internal
 */
export const tipSource = (
  field: VaporField,
  which: "wing" | "second",
): TipSource =>
  which === "wing"
    ? {
        leadingMeters: field.tipLeadingMeters,
        chordMeters: field.tipChordMeters,
        heightMeters: field.tipHeightMeters,
        semispanMeters: field.semispanMeters,
        circulation: field.tipCirculation,
        core2SquareMeters: field.tipCore2SquareMeters,
        start2SquareMeters: field.tipStart2SquareMeters,
        rollupMeters: field.tipRollupMeters,
        growthMeters: field.tipGrowthMeters,
        descent: field.tipDescent,
        reachMeters: field.tipReachMeters,
        vortexKelvin: field.vortexKelvin,
        cosAlpha: field.cosAlpha,
        sinAlpha: field.sinAlpha,
        flowZ: field.flowZ,
        positive: sideLoading(field, field.semispanMeters),
        negative: sideLoading(field, -field.semispanMeters),
      }
    : {
        leadingMeters: field.secondTipLeadingMeters,
        chordMeters: field.secondTipChordMeters,
        heightMeters: field.secondTipHeightMeters,
        semispanMeters: field.secondSemispanMeters,
        circulation: field.secondCirculation,
        core2SquareMeters: field.secondCore2SquareMeters,
        start2SquareMeters: field.secondStart2SquareMeters,
        rollupMeters: field.secondRollupMeters,
        growthMeters: field.secondGrowthMeters,
        descent: field.secondDescent,
        reachMeters: field.secondReachMeters,
        vortexKelvin: field.vortexKelvin,
        cosAlpha: field.cosAlpha,
        sinAlpha: field.sinAlpha,
        flowZ: field.flowZ,
        positive: sideLoading(field, field.secondSemispanMeters),
        negative: sideLoading(field, -field.secondSemispanMeters),
      };

/**
 * How much more than the symmetric loading a station carries, in a roll
 * or a sideslip.
 *
 * A roll at p raises the angle of attack of the downgoing wing by p y / V,
 * growing out to the tip; a sideslip unsweeps the windward wing, whose
 * loading goes as cos² of its sweep, 1 + 2β tan Λ.
 * @param field The field
 * @param span How far out, signed: +z or -z
 * @returns A multiplier on the loading
 * @internal
 */
export const sideLoading = (field: VaporField, span: number): number =>
  Math.min(
    Math.max(
      1 +
        (field.rollBias * span) / Math.max(field.semispanMeters, 1e-3) +
        field.slipBias * Math.sign(span),
      SIDE_LOADING[0],
    ),
    SIDE_LOADING[1],
  );

/** A tip vortex's deficit, so far from its axis. */
const wellDeficit = (
  tip: TipSource,
  circulation: number,
  radius2: number,
  core2: number,
): number =>
  (tip.vortexKelvin * circulation * circulation) /
  Math.max(radius2 + core2, 1e-6);

/** Over the wing it is forming along the tip chord, from its leading edge */
const formingDeficit = (
  tip: TipSource,
  circulation: number,
  side: number,
  point: Vector3,
): number => {
  const from = tip.leadingMeters;
  const chord = tip.chordMeters;
  const formed = clamped((point.x - from) / Math.max(chord, 1e-3), 0, 1);

  scratchTrail.set(
    clamped(point.x, from, from + chord),
    tip.heightMeters,
    side * tip.semispanMeters,
  );

  return wellDeficit(
    tip,
    circulation * TIP_START_SHARE * formed,
    scratchTrail.distanceToSquared(point),
    tip.start2SquareMeters,
  );
};

/**
 * One tip vortex's deficit at one point.
 * @param tip The surface whose tip it is
 * @param paths Its trails
 * @param side +1 or -1, which tip
 * @param point The point
 * @returns The deficit
 */
const sideDeficit = (
  tip: TipSource,
  paths: TrailPaths,
  side: number,
  point: Vector3,
): number => {
  const trail = {
    points: side > 0 ? paths.positive : paths.negative,
    spacingMeters: paths.spacingMeters,
  };
  const circulation =
    tip.circulation * (side > 0 ? tip.positive : tip.negative);
  const along = nearestAlong(trail, tip, point);

  if (along < 0) return formingDeficit(tip, circulation, side, point);

  const at = trailPoint(trail, along, scratchTrail);
  const rolled = 1 - Math.exp(-along / Math.max(tip.rollupMeters, 1e-3));

  return wellDeficit(
    tip,
    circulation * (TIP_START_SHARE + (1 - TIP_START_SHARE) * rolled),
    at.distanceToSquared(point),
    tip.start2SquareMeters +
      (tip.core2SquareMeters - tip.start2SquareMeters) * rolled +
      tip.growthMeters * along,
  );
};

/**
 * How one surface's tip vortices are laid.
 * @param tip The surface's tips
 * @returns The layout
 */
const sourceLayout = (tip: TipSource): TrailLayout => ({
  tipX: tip.leadingMeters + tip.chordMeters,
  tipY: tip.heightMeters,
  semispanMeters: tip.semispanMeters,
  cosAlpha: tip.cosAlpha,
  sinAlpha: tip.sinAlpha,
  flowZ: tip.flowZ,
  descent: tip.descent,
  rollupMeters: tip.rollupMeters,
  lengthMeters: Math.max(tip.reachMeters, 1),
});

/**
 * How the tip vortices are laid, from a field.
 * @param field The field
 * @param which The wing's, or a canard's or a tailplane's
 * @returns The layout
 * @internal
 */
export const trailLayout = (
  field: VaporField,
  which: "wing" | "second" = "wing",
): TrailLayout => sourceLayout(tipSource(field, which));

const scratchTrail = new Vector3();

const scratchPoint = new Vector3();
