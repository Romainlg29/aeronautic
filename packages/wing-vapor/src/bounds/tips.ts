import { tipSource, trailLayout, type TipSource } from "../field/tipVortices";
import { straightTrails, type TrailHistory, type TrailPaths } from "../trails";
import { MAX_TRAIL_METERS, TIP_START_SHARE } from "../vaporConstants";
import type { VaporBox, VaporField, VaporGeometry } from "../vaporTypes";

/**
 * How wide and how far one surface's tip vortices can fog.
 * @param tip Its tips
 * @param vortexKelvin The field's
 * @param needed The deficit that condenses
 * @returns The tube's radius and its length, or null if nothing of it fogs
 */
const tipReach = (tip: TipSource, vortexKelvin: number, needed: number) => {
  const strongest = tip.circulation * Math.max(tip.positive, tip.negative);
  const well = vortexKelvin * strongest * strongest;

  // Rolled up, and as it leaves the trailing edge: a vortex too weak to fog
  // once its core has grown may still fog for a while behind the tip
  const widest = well / needed - tip.core2SquareMeters;
  const first =
    (well * TIP_START_SHARE * TIP_START_SHARE) / needed -
    tip.start2SquareMeters;

  if (needed >= 1 || tip.circulation <= 0 || (widest <= 0 && first <= 0)) {
    return null;
  }

  return {
    // Never wider than the whole circulation round the thinnest core
    bound:
      Math.sqrt(Math.max(well / needed - tip.start2SquareMeters, 0)) * 1.15 +
      0.1,
    reach: Math.min(
      widest > 0 ? widest / Math.max(tip.growthMeters, 1e-9) : tip.rollupMeters,
      MAX_TRAIL_METERS,
    ),
  };
};

/** The box round both tips, and every point of both trails */
const boxTrails = (
  tip: TipSource,
  trails: TrailPaths,
  bound: number,
): VaporBox => {
  const min: VaporBox["min"] = [
    tip.leadingMeters - bound,
    tip.heightMeters - bound,
    -tip.semispanMeters - bound,
  ];
  const max: VaporBox["max"] = [
    tip.leadingMeters + tip.chordMeters + bound,
    tip.heightMeters + bound,
    tip.semispanMeters + bound,
  ];

  for (const points of [trails.positive, trails.negative]) {
    // By number: an iterator here took a tenth of the whole frame
    for (let axis = 0; axis < 3; axis++) {
      let low = min[axis] + bound;
      let high = max[axis] - bound;

      for (let index = axis; index < points.length; index += 3) {
        const value = points[index];

        if (value < low) low = value;
        if (value > high) high = value;
      }

      min[axis] = low - bound;
      max[axis] = high + bound;
    }
  }

  return { min, max };
};

const reachSurface = (
  field: VaporField,
  which: "wing" | "second",
  bound: number,
  reach: number,
) => {
  if (which === "wing") {
    field.tipBoundMeters = bound;
    field.tipReachMeters = reach;
  } else {
    field.secondBoundMeters = bound;
    field.secondReachMeters = reach;
  }
};

/**
 * Bound the tip vortices, the wing's and a canard's or a tailplane's, and lay
 * their trails as far as they reach.
 * @param geometry The field, whose trails and tip bounds are written
 * @param needed The deficit that condenses
 * @param history The path flown, if there is one
 * @returns A box round each surface's that can fog
 * @internal
 */
export const boundTips = (
  geometry: VaporGeometry,
  needed: number,
  history?: TrailHistory,
): VaporBox[] => {
  const { field } = geometry;
  const boxes: VaporBox[] = [];

  for (const which of ["wing", "second"] as const) {
    const tip = tipSource(field, which);
    const reached = tipReach(tip, field.vortexKelvin, needed);

    if (!reached) continue;

    reachSurface(field, which, reached.bound, reached.reach);

    const layout = trailLayout(field, which);
    const trails = history?.paths(layout) ?? straightTrails(layout);

    if (which === "wing") geometry.trails = trails;
    else geometry.secondTrails = trails;

    boxes.push(boxTrails(tip, trails, reached.bound));
  }

  return boxes;
};
