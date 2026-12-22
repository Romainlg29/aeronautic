import type { AirframeViews, DepthView } from "@aeronautic/core";
import type { BodyShape } from "./shapes";
import { oriented, silhouette } from "./views";

/**
 * The body's volume and the largest cross-section, from the depth between the
 * views above and below. The volume is the body's alone: the wing's does not
 * turn the aircraft broadside.
 */
const measureSections = (top: DepthView, bodyHalfMeters: number) => {
  const plan = oriented(top, 0);
  let volume = 0;
  let largest = 0;

  for (let along = 0; along < plan.along; along++) {
    let section = 0;

    for (let across = 0; across < plan.across; across++) {
      const pixel = plan.pixel(along, across);
      const depth = top.far[pixel] - top.near[pixel];
      const slice = depth > 0 ? depth * top.cellMeters : 0;
      const isBody = Math.abs(plan.second(across)) <= bodyHalfMeters;

      section += slice;
      volume += isBody ? slice * top.cellMeters : 0;
    }

    largest = Math.max(largest, section);
  }

  return { volume, largest };
};

/** What the wind sees from the side, and where its middle is */
const measureProfile = (side: DepthView) => {
  const profile = oriented(side, 0);
  let pixels = 0;
  let moment = 0;

  for (let along = 0; along < profile.along; along++) {
    for (let across = 0; across < profile.across; across++) {
      if (Number.isNaN(side.near[profile.pixel(along, across)])) continue;

      pixels += 1;
      moment += profile.first(along);
    }
  }

  return {
    area: pixels * side.cellMeters * side.cellMeters,
    middle: pixels > 0 ? moment / pixels : 0,
  };
};

/**
 * The body and skin, from the views. What the air wets is estimated as Raymer
 * does, from the silhouettes above and beside: 3.4 times their average.
 * @param views The six views
 * @param bodyHalfMeters How far out the body goes from the centre line
 * @returns The body
 * @internal
 */
export const measureBody = (
  views: AirframeViews,
  bodyHalfMeters: number,
): BodyShape => {
  const { top, side } = views;
  const { volume, largest } = measureSections(top, bodyHalfMeters);
  const profile = measureProfile(side);

  return {
    wettedAreaSquareMeters: (3.4 * (silhouette(top) + silhouette(side))) / 2,
    crossSectionSquareMeters: largest,
    lengthMeters: Math.max(views.max[0] - views.min[0], 1e-3),
    volumeCubicMeters: volume,
    sideAreaSquareMeters: profile.area,
    sideAreaAtMeters: profile.middle,
  };
};
