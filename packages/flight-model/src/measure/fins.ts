import type { AirframeViews, DepthView } from "@aeronautic/core";
import type { FinShape } from "./shapes";
import { oriented } from "./views";

/** A fin rises at least this far over the body it stands on */
const FIN_MIN_HEIGHT_METERS = 0.25;

/** And stands on the aft part of it: ahead of that is a canopy */
const FIN_AFT = 0.55;

/**
 * Down a fin its chord grows a little a row. Where it leaps it has met what
 * it stands on
 */
const FIN_LEAP = 1.35;

/** Further out than this is a pair of fins, not half of one's thickness */
const PAIR_METERS = 0.3;

/** One row of the side view: its height, its edges and how far out it is */
type Row = { height: number; lead: number; trail: number; out: number };

/**
 * Fit a straight line through points.
 * @param points Each a height and a value
 * @returns The value at a height
 */
const line = (points: readonly (readonly [number, number])[]) => {
  const count = points.length;
  const my = points.reduce((sum, [y]) => sum + y, 0) / count;
  const mv = points.reduce((sum, [, value]) => sum + value, 0) / count;
  let over = 0;
  let under = 0;

  for (const [y, value] of points) {
    over += (y - my) * (value - mv);
    under += (y - my) ** 2;
  }

  const slope = under > 0 ? over / under : 0;

  return { slope, at: (y: number) => mv + slope * (y - my) };
};

/** Read one row of the aft body, or null if nothing is there */
const readRow = (side: DepthView, across: number, from: number): Row | null => {
  const profile = oriented(side, 0);
  const half = side.cellMeters / 2;
  const seen: { x: number; out: number }[] = [];

  for (let along = 0; along < profile.along; along++) {
    const x = profile.first(along);
    const pixel = profile.pixel(along, across);

    if (x < from || Number.isNaN(side.near[pixel])) continue;

    seen.push({ x, out: (side.far[pixel] - side.near[pixel]) / 2 });
  }

  if (seen.length < 2) return null;

  const stations = seen.map(({ x }) => x);

  return {
    height: profile.second(across),
    lead: Math.min(...stations) - half,
    trail: Math.max(...stations) + half,
    out: seen.reduce((sum, { out }) => sum + out, 0) / seen.length,
  };
};

/** The aft body's rows, from the top down */
const readRows = (views: AirframeViews): Row[] => {
  const from = views.min[0] + (views.max[0] - views.min[0]) * FIN_AFT;
  const { across: count } = oriented(views.side, 0);

  return Array.from({ length: count }, (_unused, across) =>
    readRow(views.side, across, from),
  )
    .filter((row): row is Row => row !== null)
    .sort((left, right) => right.height - left.height);
};

/**
 * The rows that are fin: from the tip down until the chord leaps, or the skin
 * is met. The tip's own row is part empty, so growing starts under it.
 */
const finRows = (
  rows: readonly Row[],
  skin: (out: number) => number,
  cellMeters: number,
): Row[] => {
  const end = rows.findIndex((row, index) => {
    if (index === 0) return false;

    const above = rows[index - 1];
    const hasLeapt =
      index > 1 &&
      row.trail - row.lead > (above.trail - above.lead) * FIN_LEAP + cellMeters;

    return hasLeapt || row.height < skin(above.out);
  });

  return rows.slice(0, end < 0 ? rows.length : end);
};

/**
 * Find the fins, from the side: what stands over the aft body. Straight edges
 * through their rows, carried down to the skin they stand on.
 * @param views The six views
 * @param skin How high the skin is, this far out from the centre line
 * @returns The fin or the pair, or null for an aircraft with none
 * @internal
 */
export const measureFins = (
  views: AirframeViews,
  skin: (out: number) => number,
): FinShape | null => {
  const { cellMeters } = views.side;
  const rows = finRows(readRows(views), skin, cellMeters);

  if (rows.length < 3) return null;

  const tip = rows[0].height + cellMeters / 2;
  const read = rows.slice(1);
  const fit = (side: "lead" | "trail" | "out") =>
    line(read.map((row) => [row.height, row[side]] as const));
  const lead = fit("lead");
  const trail = fit("trail");
  const out = fit("out");
  const isPair = out.at(tip) > PAIR_METERS;
  const lowest = read.at(-1)!.height;
  const root = Math.min(skin(isPair ? out.at(lowest) : 0), lowest);

  if (tip - root < FIN_MIN_HEIGHT_METERS) return null;

  return {
    count: isPair ? 2 : 1,
    offsetMeters: isPair ? Math.max(out.at(root), 0) : 0,
    cantRadians: isPair ? Math.atan(out.slope) : 0,
    rootMeters: root,
    heightMeters: tip - root,
    rootChordMeters: Math.max(trail.at(root) - lead.at(root), cellMeters),
    tipChordMeters: Math.max(trail.at(tip) - lead.at(tip), cellMeters),
    leadingMeters: lead.at(root),
    sweepRadians: Math.max(Math.atan(lead.slope), 0),
  };
};
